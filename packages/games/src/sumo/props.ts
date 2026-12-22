import type { BufferGeometry } from "three";
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Setting } from "./conditions.ts";
import { MODELS } from "./models.ts";
import type { PickupKind } from "./pickups.ts";
import { CLOUD_LEVEL } from "./settings.ts";

type Model = keyof typeof MODELS.colors;
type Vec3 = readonly [number, number, number];
type Random = () => number;

interface Placing {
  at?: Vec3;
  /** Euler angles. */
  turn?: Vec3;
  size?: Vec3 | number;
  /** Light it gives off, as a multiple of its colour. */
  glow?: number;
  /** Visible facets: for rock only. */
  flat?: boolean;
}

/** Faces that meet at less than this are shaded as one smooth surface. */
const CREASE = Math.PI / 4;

/** Collects coloured primitives into one geometry, so a whole object or scene is one draw call. */
class Kit {
  private parts: Array<BufferGeometry> = [];

  add(
    shape: BufferGeometry,
    color: string | ((normal: Vector3) => string),
    how: Placing = {},
  ): this {
    const { at = [0, 0, 0], turn = [0, 0, 0], size = 1, glow = 0, flat = false } = how;
    let part = shape.index ? shape.toNonIndexed() : shape.clone();
    shape.dispose();
    for (const name of Object.keys(part.attributes)) {
      if (name !== "position") {
        part.deleteAttribute(name);
      }
    }
    const scale = typeof size === "number" ? new Vector3(size, size, size) : new Vector3(...size);
    part.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn)),
        scale,
      ),
    );
    if (flat) {
      part.computeVertexNormals(); // unindexed, so these are the faces' own
    } else {
      part = toCreasedNormals(part, CREASE);
    }
    const normals = part.getAttribute("normal");
    const colors: Array<number> = [];
    const c = new Color();
    const n = new Vector3();
    for (let i = 0; i < normals.count; i++) {
      c.set(typeof color === "string" ? color : color(n.fromBufferAttribute(normals, i)));
      colors.push(c.r, c.g, c.b);
    }
    part.setAttribute("color", new Float32BufferAttribute(colors, 3));
    part.setAttribute("glow", new Float32BufferAttribute(Array(normals.count).fill(glow), 1));
    this.parts.push(part);
    return this;
  }

  /** A loaded model, each part in its own colour unless `colors` names another; null leaves it out. */
  model(
    asset: Model,
    how: Placing & {
      colors?: Record<string, string | ((normal: Vector3) => string) | null>;
      /** Light a part gives off, by its name. */
      glows?: Record<string, number>;
    } = {},
  ): this {
    const { colors = {}, glows = {}, ...placing } = how;
    for (const [name, part] of MODELS.get(asset)) {
      const color = name in colors ? colors[name] : part.color;
      if (color !== null) {
        this.add(part.geometry.clone(), color, {
          ...placing,
          glow: glows[name] ?? 0,
          flat: name === "rock",
        });
      }
    }
    return this;
  }

  build(): BufferGeometry {
    const whole = mergeGeometries(this.parts);
    for (const part of this.parts) {
      part.dispose();
    }
    return whole;
  }
}

// --- Drum -----------------------------------------------------------------------------------------

/** A standing taiko, as wide as the rules say, its foot at y = 0. */
export function drumGeometry(): BufferGeometry {
  return new Kit().model("drum", { glows: { glow_studs: 0.1 } }).build();
}

// --- Pickups --------------------------------------------------------------------------------------

/** Every pickup has its own outline; the colour of its light only backs it up. */
export const PICKUPS: Record<PickupKind, { beam: string; build: () => BufferGeometry }> = {
  /** Rice ball: a feast that makes him huge. */
  giant: {
    beam: "#ffb52e",
    build: () => new Kit().model("pickup_giant", { glows: { glow_rice: 0.1 } }).build(),
  },
  /** Rings round a ball: a blast going outward. */
  shockwave: {
    beam: "#a56bff",
    build: () =>
      new Kit()
        .model("pickup_shockwave", { glows: { glow_core: 0.5, glow_ring: 0.35, glow_ring2: 0.35 } })
        .build(),
  },
  spikes: {
    beam: "#ff3b30",
    build: () => new Kit().model("pickup_spikes", { glows: { glow_body: 0.15 } }).build(),
  },
  ice: {
    beam: "#35d0ff",
    build: () =>
      new Kit().model("pickup_ice", { glows: { glow_ice: 0.3, glow_core: 0.5 } }).build(),
  },
};

// --- Scenery --------------------------------------------------------------------------------------

/** A place for an instanced prop: position, turn about y and scale. */
export interface Spot {
  at: Vec3;
  turn: number;
  size: number;
}

export interface Scenery {
  /** Everything that appears once, merged. */
  fixed: BufferGeometry;
  /** Repeated props. */
  repeats: Array<{ geometry: BufferGeometry; spots: Array<Spot>; sway: boolean }>;
}

const BASE = CLOUD_LEVEL - 4; // hidden under the clouds

/**
 * What stands in the clouds. The match camera looks down at about 50°: above the platform's far
 * edge it sees only up to y ≈ 1.5, so the scenery is low and lies behind and beside the platform.
 */
export function buildScenery(setting: Setting, random: Random): Scenery {
  return { sunset, lanterns, snow }[setting](random);
}

/** A rock standing in the clouds, its flat top at `y`. */
function islet(
  kit: Kit,
  [x, y, z]: Vec3,
  wide: number,
  top: string,
  rock: string,
  random: Random,
): void {
  // The model is 2.7 m wide at its top and 5 m tall.
  const out = wide / 2.7;
  kit.model("islet", {
    at: [x, y, z],
    turn: [0, random() * 6, 0],
    size: [out, (y - BASE) / 5, out],
    colors: { top, rock },
  });
}

/** Torii: a gate with a curved double lintel, its posts `2 * half` apart, the top of them at `y`. */
function torii(kit: Kit, [x, y, z]: Vec3, half: number, red: string, snow: string | null): void {
  // The model is 7.5 m wide.
  kit.model("torii", {
    at: [x, y, z],
    size: half / 2.5,
    colors: { post: red, snow },
    glows: { glow_plaque: 0.15 },
  });
}

/** Autumn tree. Foot at y = 0. */
function leafTree(leaf: string, leafDark: string): BufferGeometry {
  return new Kit().model("maple", { colors: { leaf, leaf_dark: leafDark } }).build();
}

function pine(snowy: string, green: string): BufferGeometry {
  return new Kit().model("frosted_pine", { colors: { snow: snowy, leaf: green } }).build();
}

/** Stone lantern with a lit window; `snow` caps it in the mountains. */
function stoneLantern(stone: string, flame: string, snow: string | null): BufferGeometry {
  return new Kit()
    .model("stone_lantern", {
      colors: { stone, glow_flame: flame, snow },
      glows: { glow_flame: 1 },
    })
    .build();
}

function sunset(random: Random): Scenery {
  const kit = new Kit();
  const rock = "#c4806c";
  const moss = "#80ad4a";
  torii(kit, [0, -1.1, -17.5], 6.6, "#cc4a34", null);
  const spots: Array<Spot> = [];
  const lamps: Array<Spot> = [];
  const place = (x: number, y: number, z: number, wide: number, trees: number, lamp: boolean) => {
    islet(kit, [x, y, z], wide, moss, rock, random);
    for (let i = 0; i < trees; i++) {
      const a = random() * 6.28;
      const r = trees === 1 ? 0 : wide * 0.5;
      const at: Vec3 = [x + Math.cos(a) * r, y - 0.15, z + Math.sin(a) * r];
      spots.push({ at, turn: random() * 6, size: 0.7 + random() * 0.35 });
    }
    if (lamp) {
      lamps.push({
        at: [x - Math.sign(x) * wide * 0.6, y - 0.05, z + wide * 0.45],
        turn: 0,
        size: 1,
      });
    }
  };
  place(-18, -3, -11, 2.9, 2, true);
  place(-16.6, -4.2, 3.5, 1.9, 1, true);
  place(18.6, -3.4, -13.5, 2.7, 2, true);
  place(17.4, -4, -2, 2.1, 1, true);
  place(-26, -4.5, -21, 3, 2, false);
  place(27, -4, -24, 3.2, 2, false);
  return {
    fixed: kit.build(),
    repeats: [
      { geometry: leafTree("#f08a3c", "#d9603c"), spots, sway: false },
      { geometry: stoneLantern("#d8c2b0", "#ffc864", null), spots: lamps, sway: false },
    ],
  };
}

/** Paper lantern hanging from y = 0. */
function paperLantern(): BufferGeometry {
  return new Kit().model("paper_lantern", { glows: { glow_paper: 0.8, glow_band: 0.5 } }).build();
}

/** Thin rod between two points. */
function beam(kit: Kit, from: Vector3, to: Vector3, thick: number, color: string): void {
  const way = to.clone().sub(from);
  const long = way.length();
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.normalize()),
  );
  const mid = from.clone().add(to).multiplyScalar(0.5);
  kit.add(new CylinderGeometry(thick, thick, long, 6), color, {
    at: [mid.x, mid.y, mid.z],
    turn: [turn.x, turn.y, turn.z],
  });
}

function pagoda(kit: Kit, [x, y, z]: Vec3, wide: number, turn: number): void {
  // The model is 9 m wide at its lower roof.
  kit.model("pagoda", {
    at: [x, y, z],
    turn: [0, turn, 0],
    size: (wide * 2.2) / 9,
    glows: { glow_window: 0.9, glow_finial: 0.2 },
  });
}

function lanterns(random: Random): Scenery {
  const kit = new Kit();
  pagoda(kit, [-23, -8, -19], 5.4, 0.5);
  pagoda(kit, [22.5, -8.4, -17], 4.6, -0.4);
  pagoda(kit, [6, -9.6, -27], 5, 0.1);
  // Posts round the back and sides, with strings of lanterns sagging between them.
  const posts: Array<Vec3> = [
    [-16.8, 1.6, 6],
    [-18, 1.8, -4],
    [-13.6, 1.2, -13.5],
    [-4.8, 0.6, -17.5],
    [4.8, 0.6, -17.5],
    [13.6, 1.2, -13.5],
    [18, 1.8, -4],
    [16.8, 1.6, 6],
  ];
  const hung: Array<Spot> = [];
  posts.forEach(([x, y, z], i) => {
    const tall = y - BASE;
    kit.add(new CylinderGeometry(0.13, 0.2, tall, 7), "#b0503a", { at: [x, BASE + tall / 2, z] });
    kit.add(new ConeGeometry(0.32, 0.35, 7), "#f2c230", { at: [x, y + 0.15, z], glow: 0.2 });
    const next = posts[i + 1];
    if (!next) {
      return;
    }
    const from = new Vector3(x, y - 0.1, z);
    const to = new Vector3(next[0], next[1] - 0.1, next[2]);
    const count = 6;
    const at = (t: number) => {
      const p = from.clone().lerp(to, t);
      p.y -= 4 * t * (1 - t) * 1.1;
      return p;
    };
    const links = 10;
    for (let k = 0; k < links; k++) {
      beam(kit, at(k / links), at((k + 1) / links), 0.06, "#d2a66b");
    }
    for (let k = 0; k < count; k++) {
      const p = at((k + 0.5) / count);
      hung.push({ at: [p.x, p.y, p.z], turn: random() * 6, size: 0.9 + 0.25 * random() });
    }
  });
  return { fixed: kit.build(), repeats: [{ geometry: paperLantern(), spots: hung, sway: true }] };
}

/** A mountain top breaking through the clouds. */
function peak(kit: Kit, [x, y, z]: Vec3, wide: number, random: Random): void {
  // The model is 9 m deep with its summit at the top, 9 m out at the bottom.
  const out = wide / 9;
  kit.model("peak", {
    at: [x, y, z],
    turn: [0, random() * 6, 0],
    size: [out, (y - BASE) / 9, out],
  });
}

function snow(random: Random): Scenery {
  const kit = new Kit();
  peak(kit, [-11, -0.6, -25], 9, random);
  peak(kit, [5, -1.4, -28], 10, random);
  peak(kit, [-25, -1, -17], 8.5, random);
  peak(kit, [20, -0.4, -22], 9, random);
  peak(kit, [30, -2, -14], 8, random);
  const trees: Array<Spot> = [];
  const lamps: Array<Spot> = [];
  const place = (x: number, y: number, z: number, wide: number, count: number, lamp: boolean) => {
    islet(kit, [x, y, z], wide, "#f4f9ff", "#8a9ccc", random);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.28 + random();
      const r = wide * 0.55;
      const at: Vec3 = [x + Math.cos(a) * r, y - 0.2, z + Math.sin(a) * r];
      trees.push({ at, turn: random() * 6, size: 0.75 + random() * 0.45 });
    }
    if (lamp) {
      lamps.push({
        at: [x - Math.sign(x) * wide * 0.65, y - 0.05, z + wide * 0.3],
        turn: 0,
        size: 1.05,
      });
    }
  };
  place(-17.8, -3.6, -6, 2.7, 4, true);
  place(-16.8, -5, 5.5, 1.8, 2, false);
  place(18, -3.8, -8, 2.7, 4, true);
  place(17.2, -5, 3, 2, 3, false);
  place(-15.5, -4.4, -15.5, 1.8, 2, false);
  torii(kit, [11.5, -0.6, -17.5], 2.6, "#cc4a34", "#f4f9ff");
  return {
    fixed: kit.build(),
    repeats: [
      { geometry: pine("#f4f9ff", "#4f8a62"), spots: trees, sway: false },
      { geometry: stoneLantern("#c4d0e4", "#ffc864", "#f4f9ff"), spots: lamps, sway: false },
    ],
  };
}

/** Loose piece of ground. */
export function chunkGeometry(color: string): BufferGeometry {
  return new Kit().model("chunk", { colors: { rock: color } }).build();
}
