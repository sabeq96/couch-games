// The yard round the road: the lawn, the patio, sandbox, paddling pool, mud and vegetable patch,
// the toys and household things that stand about, the swing over the start, the yard fence and, at
// night, paper lanterns. All only scenery.
import {
  AdditiveBlending,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, InstancedMesh, Matrix4, Object3D, Texture } from "three";
import { PALETTE } from "@couch/theme";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Conditions } from "../home/conditions.ts";
import { mergeModel } from "../home/model.ts";
import { toyMaterial } from "../look.ts";
import { canvasTexture } from "./canvas.ts";
import { OVER_GROUND, SHADOW, Tris, copies, stand } from "./mesh.ts";
import { MODELS } from "./models.ts";
import type { Model } from "./models.ts";
import { clearOfOthers } from "./road.ts";
import type { Air, Chunks } from "./shader.ts";
import { RIM, shade } from "./shader.ts";
import { roadHeight } from "./terrain.ts";
import { buildPieces, clearOfPieces } from "./setpieces.ts";
import type { Vec2 } from "./track.ts";
import {
  FENCE,
  SHORTCUT,
  TRACK_BOUNDS,
  TRACK_LENGTH,
  cutLocate,
  cutPointAt,
  locate,
  offset,
  pointAt,
} from "./track.ts";

/** m from the track's bounds to the yard fence, and on to where the lawn ends. */
export const MARGIN = 55;
const LAWN_MARGIN = 75;

const LAWN = { clear: "#6f9c46", overcast: "#69934a", rain: "#55823f", snow: "#dde8f6" };
/** The evening sun is orange enough to turn white snow into the colour of the sand. */
const DUSK_SNOW = "#93aef4";

/** Where the flat things on the lawn lie: their middle and size. */
const POOL = { ...cutPointAt(SHORTCUT.jump.lip + SHORTCUT.jump.gap / 2).pos, r: 21 };
const MUD = { x: 135, y: 74, r: 17 };
const VEG = { x: -180, y: 62, w: 40, h: 44 };

/** m from which flowers and tufts of grass are a pixel or two. */
const SMALL_SIGHT = 130;

export interface Yard {
  objects: Array<Object3D>;
  /** Those of them that are copies. */
  instanced: Array<InstancedMesh>;
  dispose(): void;
}

/** Small seeded generator: the yard is the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** m from `p` to the middle of the nearest road or board. */
function fromRoad(p: Vec2): number {
  const road = dist(p, pointAt(locate(p).along).pos);
  return Math.min(road, dist(p, cutPointAt(cutLocate(p).along).pos) + 4);
}

/** Stripes mown into the lawn, one soft wide pattern. */
const MOWN: Chunks = {
  vertexHead: "varying vec3 vWorld;",
  vertex: "vWorld = transformed;",
  head: "varying vec3 vWorld;",
  color: /* glsl */ `
    diffuseColor.rgb *= 0.95 + 0.1 * smoothstep(-0.3, 0.3, sin(dot(vWorld.xz, vec2(0.22, 0.1))));
  `,
};

/** The pool's water, with slow ripples in it. */
const WATER: Chunks = {
  vertexHead: "varying vec3 vWorld;",
  vertex: "vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
  head: "varying vec3 vWorld;",
  color: /* glsl */ `
    float wave = sFbm(vWorld.xz * 0.25 + vec2(surfaceTime * 0.25, surfaceTime * 0.1));
    diffuseColor.rgb *= 0.9 + 0.2 * wave;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.9, 0.97), 0.5 * smoothstep(0.7, 0.76, wave));
  `,
};

/** A soft round pool of lamp light. */
function glowTexture(): Texture {
  return canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,196,120,0.3)");
    grad.addColorStop(0.6, "rgba(255,190,110,0.12)");
    grad.addColorStop(1, "rgba(255,190,110,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

/** The gummy bear put together at its joints, its jelly one colour; faces +x. */
function bear(jelly: string): BufferGeometry {
  const parts = MODELS.get("gummy_bear");
  const colors = (only: Array<string>) =>
    Object.fromEntries(
      [...parts.keys()].map((n) => [
        n,
        only.includes(n) ? (n === "face" ? "#5a2222" : jelly) : null,
      ]),
    );
  const at = (name: string, x: number, y: number) =>
    mergeModel(parts, colors([name])).translate(x, y, 0);
  const pieces = [
    mergeModel(parts, colors(["body", "head", "face"])),
    at("arm", -0.3, 0.92),
    at("arm", 0.3, 0.92),
    at("leg", -0.16, 0.5),
    at("leg", 0.16, 0.5),
  ];
  const whole = mergeGeometries(pieces).rotateY(Math.PI / 2);
  pieces.forEach((p) => p.dispose());
  return whole;
}

/** The pineapple sumo standing, arms a little out; faces +x. Its limbs hang from their joints. */
function sumo(belt: string): BufferGeometry {
  const parts = MODELS.get("pineapple");
  const at = (names: Array<string>, x: number, y: number, z: number, lean = 0) =>
    mergeModel(
      parts,
      Object.fromEntries(
        [...parts].map(([n, p]) => [
          n,
          names.includes(n) ? (n.startsWith("belt_") ? belt : p.color) : null,
        ]),
      ),
    )
      .rotateY(Math.PI / 2)
      .rotateX(lean)
      .translate(x, y, z);
  const torso = ["skin_torso", "rind_marks", "belt_waist", "edge_waist", "face", "glint", "cheek"];
  const pieces = [
    at(torso, 0, 0, 0),
    at(["leaves"], 0.07, 1.6, 0),
    at(["belt_strands"], 0.57, 0.6, 0),
  ];
  const [spread, arm] = [0.3, 0.36];
  for (const s of [-1, 1]) {
    pieces.push(
      at(["skin_arm"], -0.02, 1.36, s * 0.55, -s * spread),
      at(["skin_fore"], -0.02, 1.36 - arm * Math.cos(spread), s * (0.55 + arm * Math.sin(spread))),
      at(["skin_thigh"], 0, 0.6, s * 0.33),
      at(["skin_shin"], 0, 0.31, s * 0.33),
      at(["skin_foot"], 0, 0.12, s * 0.33),
    );
  }
  const whole = mergeGeometries(pieces);
  pieces.forEach((p) => p.dispose());
  return whole;
}
/** The belts the watching sumos wear. */
const BELTS = ["#2f6fd0", "#d9534f", "#7a5bb5"];

/** Model, x, y, heading, size. */
type Thing = readonly [Model, number, number, number, number];

/** A garden hose: left where it was dropped, coiled at its tap end. */
function hose(): BufferGeometry {
  // Where it lies, m south of the middle of the map.
  const south = 35;
  const coil = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * 5 * Math.PI;
    const r = 4 + i * 0.09;
    return new Vector3(-163 + Math.cos(a) * r, 0.5 + (i % 3) * 0.05, 52 + south + Math.sin(a) * r);
  });
  const run = [
    [-164, 44],
    [-160, 30],
    [-170, 18],
    [-166, -2],
    [-172, -12],
  ].map(([x, z]) => new Vector3(x, 0.45, z + south));
  return new TubeGeometry(new CatmullRomCurve3([...coil, ...run]), 400, 0.45, 8);
}

/** The big things, placed by hand beside what they belong to. */
const THINGS: ReadonlyArray<Thing> = [
  // Patio.
  ["lemonade", -150, 66, 0, 1.4],
  ["mug", -134, 72, 2.4, 2.4],
  ["mug", -58, 134, -0.6, 2.4],
  ["sneaker", -112, 140, 2.9, 2],
  ["watering_can", -40, 136, 2.6, 1.6],
  // Sandbox.
  ["sandcastle", 150, 10, 0.5, 4],
  ["bucket", 120, -5, -0.3, 3.4],
  ["toy_spade", 172, 4, 1.2, 2.2],
  ["dump_truck", 110, 2, 2.2, 2],
  ["bucket", 190, -10, 1.4, 2.6],
  // Mud.
  ["flip_flop", 130, 72, 0.7, 3],
  ["flip_flop", 143, 64, 0.2, 3],
  ["dump_truck", 155, 84, -2.4, 1.6],
  // Vegetable patch.
  ["watering_can", -148, 70, 2.2, 2],
  ["herb_pot", -146, 52, 0, 1.6],
  ["herb_pot", -138, 42, 1, 1.3],
  // In the bends.
  ["sneaker", 190, 72, 0.8, 2.6],
  ["dump_truck", -115, 40, 0.4, 2.4],
  ["sandcastle", -40, -55, -0.6, 2.4],
  ["mug", 180, 74, 1.2, 3],
  ["lemonade", 55, 40, 0, 1.2],
  ["bucket", -215, -45, 0.4, 2.8],
  ["flip_flop", -45, 80, -1.2, 3],
];

/** Along the lap and which side the gummy bears stand to watch. */
const CROWDS: ReadonlyArray<readonly [along: number, side: 1 | -1, count: number]> = [
  [-24, 1, 8],
  [-18, -1, 8],
  [20, 1, 5],
  [430, -1, 6],
  [620, -1, 5],
  [760, -1, 5],
  [1825, 1, 7],
  [2005, -1, 6],
];
const JELLIES = ["#e2925f", "#9bbf6a", "#cfa3c8", "#e8c96a", "#8fbfc4"];

/** The flat things on the ground: patio slabs, sand, soil, mud and the vegetable rows. */
function flats(snow: string | null, wet: boolean): Tris {
  const t = new Tris();
  const rect = (x: number, z: number, w: number, h: number, y: number, col: Color) =>
    t.quad(
      [x - w / 2, y, z - h / 2],
      [x - w / 2, y, z + h / 2],
      [x + w / 2, y, z + h / 2],
      [x + w / 2, y, z - h / 2],
      col,
    );
  // Under snow everything flat takes most of the lawn's own white.
  const tone = (hex: string) =>
    snow
      ? new Color(hex).lerp(new Color(snow), 0.65)
      : new Color(hex).multiplyScalar(wet ? 0.8 : 1);
  const disc = (x: number, z: number, r: number, y: number, col: Color, wobble: number) => {
    const n = 28;
    const rim = (i: number): [number, number, number] => {
      const a = (-i / n) * 2 * Math.PI;
      const out = r * (1 + wobble * Math.sin(a * 3 + 1) + wobble * Math.sin(a * 5));
      return [x + Math.cos(a) * out, y, z + Math.sin(a) * out];
    };
    for (let i = 0; i < n; i++) {
      t.tri([x, y, z], rim(i), rim(i + 1), col);
    }
  };

  const slabs = [tone("#bd9075"), tone("#b08369")];
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 7; j++) {
      rect(-170 + i * 8, 76 + j * 8, 7.7, 7.7, 0.012, slabs[(i + j) % 2]);
    }
  }
  const box = sandbox();
  rect(box.x, box.z, box.w, box.h, 0.014, tone("#c4a263"));
  disc(MUD.x, MUD.y, MUD.r, 0.016, tone("#8a6a48"), 0.08);
  disc(MUD.x + 2, MUD.y - 1, MUD.r * 0.65, 0.018, tone("#6d4f35"), 0.12);
  rect(VEG.x, VEG.y, VEG.w, VEG.h, 0.014, tone("#8c6344"));
  for (let i = 0; i < 5; i++) {
    rect(VEG.x - 16 + i * 8, VEG.y, 3.6, VEG.h - 4, 0.016, tone("#6f4a32"));
  }
  return t;
}

/** The sandbox on the lawn: round the stretch where the road climbs into it. */
function sandbox() {
  const spots = Array.from({ length: 16 }, (_, i) => pointAt(560 + i * 10).pos);
  const [xs, ys] = [spots.map((p) => p.x), spots.map((p) => p.y)];
  const room = 24;
  const [x0, x1] = [Math.min(...xs) - room / 2, Math.max(...xs) + room / 2];
  const [y0, y1] = [Math.min(...ys) - room, Math.max(...ys) + room];
  return { x: (x0 + x1) / 2, z: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

/** The sandbox's wooden frame and the fence round the yard. */
function woodwork(): Tris {
  const t = new Tris();
  const plank = new Color("#b9824a");
  const box = sandbox();
  const edges = [
    {
      n: box.w / 6,
      at: (i: number) => ({ x: box.x - box.w / 2 + 6 * i + 3, y: box.z - box.h / 2 }),
      h: 0,
    },
    {
      n: box.w / 6,
      at: (i: number) => ({ x: box.x - box.w / 2 + 6 * i + 3, y: box.z + box.h / 2 }),
      h: 0,
    },
    {
      n: box.h / 6,
      at: (i: number) => ({ x: box.x - box.w / 2, y: box.z - box.h / 2 + 6 * i + 3 }),
      h: 1,
    },
    {
      n: box.h / 6,
      at: (i: number) => ({ x: box.x + box.w / 2, y: box.z - box.h / 2 + 6 * i + 3 }),
      h: 1,
    },
  ];
  for (const edge of edges) {
    for (let i = 0; i < Math.floor(edge.n); i++) {
      const p = edge.at(i);
      // The road goes in and out through gaps in the frame.
      if (fromRoad(p) > 16) {
        t.box(p.x, p.y, 6, 1.4, 0, 1.6, plank, (edge.h * Math.PI) / 2);
      }
    }
  }

  const board = [new Color("#c9a877"), new Color("#bc9a69")];
  const rail = new Color("#8f6a41");
  const b = TRACK_BOUNDS;
  const [x0, x1] = [b.minX - MARGIN, b.maxX + MARGIN];
  const [y0, y1] = [b.minY - MARGIN, b.maxY + MARGIN];
  const sides = [
    { from: [x0, y0], to: [x1, y0], turn: 0 },
    { from: [x1, y0], to: [x1, y1], turn: Math.PI / 2 },
    { from: [x1, y1], to: [x0, y1], turn: 0 },
    { from: [x0, y1], to: [x0, y0], turn: Math.PI / 2 },
  ] as const;
  for (const { from, to, turn } of sides) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const n = Math.ceil(length / 4);
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n;
      const [x, z] = [from[0] + (to[0] - from[0]) * q, from[1] + (to[1] - from[1]) * q];
      t.box(x, z, length / n - 0.3, 0.6, 0, 9 + (i % 2) * 0.5, board[i % 2], turn);
    }
    const [mx, mz] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    for (const y of [2.4, 6.6]) {
      t.box(mx, mz, length, 1.1, y, y + 0.8, rail, turn);
    }
  }
  return t;
}

/** A whole model, its front (file −y) turned to +x. */
const model = (name: Model) => mergeModel(MODELS.get(name)).rotateY(Math.PI / 2);

export function buildYard({ time, weather }: Conditions, air: Air): Yard {
  const snow = weather === "snow";
  const lawnColor = snow && time === "evening" ? DUSK_SNOW : LAWN[weather];
  const random = seeded(7919);
  const objects: Array<Object3D> = [];
  const geometries: Array<BufferGeometry> = [];
  const materials = new Set<{ dispose(): void }>();
  const textures: Array<Texture> = [];
  const instanced: Array<InstancedMesh> = [];

  const matte = shade(toyMaterial({ vertexColors: true }), air, "yard", { light: RIM });
  const twoSided = shade(toyMaterial({ vertexColors: true, side: DoubleSide }), air, "yard2", {
    light: RIM,
  });
  materials.add(matte).add(twoSided);
  const add = (mesh: Mesh): void => {
    objects.push(mesh);
    geometries.push(mesh.geometry);
  };
  const scatter = (
    geometry: BufferGeometry,
    at: ReadonlyArray<Matrix4>,
    cast = true,
    sight = Infinity,
  ) => {
    const meshes = copies(geometry, matte, at, cast, sight);
    geometries.push(geometry);
    instanced.push(...meshes);
    objects.push(...meshes);
  };

  // The lawn.
  const b = TRACK_BOUNDS;
  const lawn = new PlaneGeometry(
    b.maxX - b.minX + 2 * LAWN_MARGIN,
    b.maxY - b.minY + 2 * LAWN_MARGIN,
  )
    .rotateX(-Math.PI / 2)
    .translate((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const grass = shade(toyMaterial({ color: lawnColor }), air, "lawn", MOWN);
  materials.add(grass);
  const ground = new Mesh(lawn, grass);
  ground.receiveShadow = true;
  // After everything standing on it, so ground hidden behind something is never shaded.
  ground.renderOrder = 1;
  add(ground);

  const painted = shade(toyMaterial({ vertexColors: true, ...OVER_GROUND }), air, "flats", {});
  materials.add(painted);
  add(flats(snow ? lawnColor : null, weather === "rain").mesh(painted));
  add(woodwork().mesh(twoSided, true));

  // The paddling pool: an inflatable ring full of water.
  // Low enough to pass under the board on both sides.
  const ring = new TorusGeometry(POOL.r, 1.1, 10, 48).rotateX(-Math.PI / 2);
  ring.translate(POOL.x, 0.7, POOL.y);
  const vinyl = shade(toyMaterial({ color: "#d9939b" }), air, "vinyl", { light: RIM });
  materials.add(vinyl);
  const rim = new Mesh(ring, vinyl);
  rim.castShadow = true;
  rim.receiveShadow = true;
  rim.layers.enable(SHADOW.still);
  add(rim);
  const water = new CircleGeometry(POOL.r, 48).rotateX(-Math.PI / 2).translate(POOL.x, 0.5, POOL.y);
  const blue = shade(toyMaterial({ color: "#58b4d1", roughness: 0.25 }), air, "water", WATER);
  materials.add(blue);
  const pool = new Mesh(water, blue);
  pool.receiveShadow = true;
  add(pool);

  const rubber = shade(toyMaterial({ color: "#5d8f7b" }), air, "hose", { light: RIM });
  materials.add(rubber);
  const snake = new Mesh(hose(), rubber);
  snake.castShadow = true;
  snake.receiveShadow = true;
  snake.layers.enable(SHADOW.still);
  add(snake);

  // The swing over the start line, and the things placed by hand.
  const byModel = new Map<Model, Array<Matrix4>>();
  const put = (name: Model, matrix: Matrix4) => {
    byModel.set(name, [...(byModel.get(name) ?? []), matrix]);
  };
  const start = pointAt(0);
  put("swing_gate", stand(start.pos.x, 0, start.pos.y, start.heading));
  for (const [name, x, y, heading, size] of THINGS) {
    put(name, stand(x, 0, y, heading, size));
  }
  put("ball", stand(POOL.x - 12, 1.9, POOL.y + 6, 0, 40));
  put("ball", stand(45, 2.1, 65, 0, 45));
  // Vegetables in their rows.
  for (let i = 0; i < 5; i++) {
    const x = VEG.x - 16 + i * 8;
    for (let z = VEG.y - 19; z <= VEG.y + 19; z += 9) {
      const p = { x, y: z };
      if (fromRoad(p) < 14) {
        continue;
      }
      if (i % 2 === 0) {
        put("tomato", stand(x, 0, z, random() * 6, 0.5 + random() * 0.15));
      } else {
        put("potato", stand(x, 0.6, z, random() * 6, 1.6 + random()));
      }
    }
  }
  // Flags where the shortcut leaves the road.
  for (const s of [-1, 1]) {
    const mouth = cutPointAt(30);
    const [x, y] = [
      mouth.pos.x - Math.sin(mouth.heading) * s * (SHORTCUT.half + 0.6),
      mouth.pos.y + Math.cos(mouth.heading) * s * (SHORTCUT.half + 0.6),
    ];
    put("flag", stand(x, 0, y, mouth.heading, 1.1));
  }

  const pieces = buildPieces({ time, weather }, air);
  for (const mesh of [...pieces.meshes, ...pieces.instanced]) {
    add(mesh);
  }
  for (const material of pieces.materials) {
    materials.add(material);
  }
  instanced.push(...pieces.instanced);

  // Small things strewn over the lawn, clear of the road and of the flat things.
  const free = (p: Vec2, room: number) =>
    fromRoad(p) > room &&
    clearOfPieces(p) &&
    dist(p, POOL) > POOL.r + 3 &&
    dist(p, MUD) > MUD.r + 2 &&
    !(Math.abs(p.x - VEG.x) < VEG.w / 2 + 2 && Math.abs(p.y - VEG.y) < VEG.h / 2 + 2);
  const anywhere = (margin: number): Vec2 => ({
    x: b.minX - margin + random() * (b.maxX - b.minX + 2 * margin),
    y: b.minY - margin + random() * (b.maxY - b.minY + 2 * margin),
  });
  const strew = (name: Model, count: number, room: number, size: [number, number], y = 0) => {
    for (let i = 0; i < count;) {
      const p = anywhere(MARGIN - 6);
      if (free(p, room)) {
        const s = size[0] + random() * (size[1] - size[0]);
        put(name, stand(p.x, y, p.y, random() * 6, s));
        i++;
      }
    }
  };
  strew("daisy", 170, 13, [1.8, 3]);
  strew("flowers", 90, 13, [1.2, 2]);
  strew("bush", 90, 17, [1.2, 2.2]);
  strew("mushroom", 30, 14, [1, 1.8]);
  // Trees along the yard fence.
  for (let i = 0; i < 46; i++) {
    const q = i / 46;
    const edge = MARGIN - 8 - random() * 6;
    const [w, h] = [b.maxX - b.minX + 2 * edge, b.maxY - b.minY + 2 * edge];
    let d = q * 2 * (w + h);
    let p: Vec2;
    if (d < w) {
      p = { x: b.minX - edge + d, y: b.minY - edge };
    } else if ((d -= w) < h) {
      p = { x: b.maxX + edge, y: b.minY - edge + d };
    } else if ((d -= h) < w) {
      p = { x: b.maxX + edge - d, y: b.maxY + edge };
    } else {
      p = { x: b.minX - edge, y: b.maxY + edge - (d - w) };
    }
    if (free(p, 22)) {
      // As tall as the tree with the swing; the two models stand 5.23 and 4.3 m at size 1.
      const [tree, height] = i % 2 === 0 ? (["round", 5.23] as const) : (["bushy", 4.3] as const);
      put(tree, stand(p.x, 0, p.y, random() * 6, (42 + random() * 8) / height));
    }
  }
  for (const [name, at] of byModel) {
    // A red rubber ball: left in its own white it reads as a boulder.
    const geometry =
      name === "ball"
        ? mergeModel(MODELS.get(name), { ball: "#d9705a" }).rotateY(Math.PI / 2)
        : model(name);
    const small = name === "daisy" || name === "flowers";
    scatter(geometry, at, !small, small ? SMALL_SIGHT : Infinity);
  }

  // Gummy bears come to watch, and pineapple sumos among them.
  const bears = JELLIES.map((): Array<Matrix4> => []);
  const sumos = BELTS.map((): Array<Matrix4> => []);
  for (const [along, s, count] of CROWDS) {
    for (let i = 0; i < count; i++) {
      const a = along + i * 2.8 + random();
      const lateral = s * (FENCE.offset + 3 + random() * 4);
      const { pos, heading } = offset(a, lateral);
      if (roadHeight(a) < 0.5 && clearOfOthers(pos, (a + TRACK_LENGTH) % TRACK_LENGTH, 14)) {
        const turn = heading - (s * Math.PI) / 2 + (random() - 0.5) * 0.6;
        const crowd = i % 3 === 1 ? sumos : bears;
        crowd[Math.floor(random() * crowd.length)].push(
          stand(pos.x, 0, pos.y, turn, 1.3 + random() * 0.3),
        );
      }
    }
  }
  bears.forEach((at, i) => scatter(bear(JELLIES[i]), at));
  sumos.forEach((at, i) => scatter(sumo(BELTS[i]), at));

  // Tufts of grass, taller than the cars, well off the road.
  const blade = new ConeGeometry(0.3, 1.6, 4).translate(0, 0.8, 0);
  const green = new Color(lawnColor).multiplyScalar(0.9);
  const rgb = Array.from({ length: blade.getAttribute("position").count }, () => green.toArray());
  blade.setAttribute("color", new Float32BufferAttribute(rgb.flat(), 3));
  const tufts: Array<Matrix4> = [];
  while (tufts.length < 2600) {
    const p = anywhere(MARGIN - 3);
    if (!free(p, 14)) {
      continue;
    }
    // In clumps of three.
    for (let k = 0; k < 3; k++) {
      const s = 0.5 + random();
      tufts.push(stand(p.x + random() * 1.4, 0, p.y + random() * 1.4, random() * 6, s));
    }
  }
  scatter(blade, tufts, false, SMALL_SIGHT);

  // Night: paper lanterns on sticks along the road, each in its pool of light.
  if (time === "night") {
    const sticks: Array<Matrix4> = [];
    const lanterns: Array<Matrix4> = [];
    const pools: Array<Matrix4> = [];
    for (let i = 0; i * 34 < TRACK_LENGTH; i++) {
      const along = i * 34 + 12;
      const s = i % 2 === 0 ? 1 : -1;
      const { pos } = offset(along, s * (FENCE.offset + 1.4));
      if (!clearOfOthers(pos, along, 14) || fromRoad(pos) < 9) {
        continue;
      }
      const y = roadHeight(along);
      sticks.push(stand(pos.x, y, pos.y));
      lanterns.push(stand(pos.x, y + 6.2, pos.y, 0, 2.2));
      const lit = offset(along, s * (FENCE.offset - 4)).pos;
      pools.push(stand(lit.x, y + 0.12, lit.y));
    }
    const stick = new ConeGeometry(0.18, 4, 6).translate(0, 2, 0);
    const wood = new Color(PALETTE.timber);
    const tone = Array.from({ length: stick.getAttribute("position").count }, () => wood.toArray());
    stick.setAttribute("color", new Float32BufferAttribute(tone.flat(), 3));
    scatter(stick, sticks);
    // A lantern gives off its own light, so it is not lit.
    const lit = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const glowMap = glowTexture();
    const glow = new MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    materials.add(lit).add(glow);
    textures.push(glowMap);
    for (const [geometry, material, at] of [
      [mergeModel(MODELS.get("paper_lantern")), lit, lanterns],
      [new PlaneGeometry(20, 20).rotateX(-Math.PI / 2), glow, pools],
    ] as const) {
      const meshes = copies(geometry, material, at, false);
      for (const mesh of meshes) {
        mesh.receiveShadow = false;
      }
      geometries.push(geometry);
      instanced.push(...meshes);
      objects.push(...meshes);
    }
  }

  return {
    objects,
    instanced,
    dispose() {
      for (const x of [...geometries, ...materials, ...textures, ...instanced]) {
        x.dispose();
      }
    },
  };
}
