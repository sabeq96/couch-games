import { BufferAttribute, Box3, Color, Float32BufferAttribute, Vector3 } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Decor, DecorKind } from "./decor.ts";
import { MODELS } from "./models.ts";
import type { Model } from "./models.ts";

// Instanced scenery: every object is a model (`models/<asset>/`) split into a few groups of parts.
// A group is one shape, and objects that share a shape share one draw call.

/** How a group is drawn; a part says so by how its name starts. */
export type Surface = "solid" | "leaf" | "window" | "glow";

export interface Shape {
  geometry: BufferGeometry;
  surface: Surface;
}
/** `<asset>/<group>`. */
export type ShapeName = string;
export type Shapes = Map<ShapeName, Shape>;

type Vec3 = readonly [number, number, number];

/** Adds one shape: `at` and `size` in the object's frame (+x forward, +y up, +z right). */
export type AddPart = (
  shape: ShapeName,
  at: Vec3,
  size: Vec3,
  color: Color | string,
  yaw?: number,
) => void;

const PICK = <T>(list: ReadonlyArray<T>, t: number): T =>
  list[Math.floor(t * list.length) % list.length];
const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);
/** A second, independent-looking 0…1 value from a tint. */
const twist = (t: number) => (t * 7.31) % 1;

const FLOWERS = ["#e8413a", "#f5d33f", "#f4f1ea", "#b45ad6", "#f08bc0", "#f08a2c"];
const WALLS = ["#f1e6cf", "#e8d7a8", "#f4f0e8", "#d9c3a5", "#c9d6d9"];
const CROWD = ["#e8413a", "#3fa7ff", "#ffd23f", "#f4f1ea", "#57d977", "#2a2a2e", "#f08a2c"];
const ADOBE = ["#d9a066", "#cf8f5a", "#e2b27c"];
const BLOCKS = ["#c9b8a6", "#a9b4c0", "#b98d78", "#d8d2c6", "#8f9bab", "#c7a27c"];
const SHOPS = ["#c9533f", "#3f7fa8", "#d9a441", "#4f9468", "#8a5a9c"];
const CARS = ["#d2433a", "#3f86c8", "#f0c040", "#e9ecef", "#3d9a72", "#33363d"];
const BALLOONS = [
  ["#f0483e", "#ffe9c4"],
  ["#ffb52e", "#3b6fd6"],
  ["#37b79a", "#fff3d6"],
  ["#c054d0", "#ffd23f"],
] as const;

type Tint = (t: number) => Color | string;

/** Parts whose colour varies from one copy to the next, by the copy's tint. */
const TINTS: Partial<Record<Model, Record<string, Tint>>> = {
  pine: { leaf: (t) => mix("#2a6b33", "#4a8f46", t) },
  round: {
    leaf: (t) => (t > 0.88 ? mix("#c9772b", "#b5512a", twist(t)) : mix("#3c8430", "#68ab38", t)),
  },
  poplar: { leaf: (t) => mix("#36792f", "#5aa03c", t) },
  birch: {
    leaf: (t) => (t > 0.8 ? mix("#d9b83a", "#e0c75a", twist(t)) : mix("#7dab3a", "#9fc04a", t)),
  },
  bushy: { leaf: (t) => mix("#2c6c30", "#4d9138", t) },
  bush: { leaf: (t) => mix("#2f6a26", "#4f8d35", t) },
  snowpine: { leaf: (t) => mix("#1f4a35", "#2f6447", t) },
  scrub: { leaf: (t) => mix("#8d8a4a", "#a99a58", t) },
  palm: { leaf: (t) => mix("#3f7f3a", "#6ea044", t) },
  flowers: { tint: (t) => PICK(FLOWERS, t) },
  cactus: { tint: (t) => mix("#4c7a3a", "#6a9447", t) },
  rock: { tint: (t) => mix("#7a7a76", "#a19b90", t) },
  boulder: { tint: (t) => mix("#b06a40", "#cf9560", t) },
  haystack: { tint: (t) => mix("#d8b54a", "#bf9433", t) },
  tyres: { tint: (t) => (t < 0.6 ? "#2a2a2e" : t < 0.8 ? "#ececec" : "#d23a2f") },
  house: { tint: (t) => PICK(WALLS, t), tint2: (t) => mix("#a3402c", "#6b4a40", twist(t)) },
  barn: { tint: (t) => mix("#9b2f24", "#7a2a20", t) },
  mesa: {
    tint: (t) => mix("#c0713f", "#b5623a", t),
    tint2: (t) => mix("#cf8450", "#c2703f", t),
  },
  pyramid: { tint: (t) => mix("#dcb570", "#d2a55e", t) },
  adobe: { tint: (t) => PICK(ADOBE, t) },
  cabin: { tint: (t) => mix("#7a5230", "#5f3f26", t) },
  snowman: { tint: (t) => PICK(CROWD, t) },
  tower: { tint: (t) => PICK(BLOCKS, t) },
  shop: { tint: (t) => PICK(BLOCKS, twist(t)), tint2: (t) => PICK(SHOPS, t) },
  car: { tint: (t) => PICK(CARS, t) },
  stall: { tint: (t) => PICK(SHOPS, t) },
  fans: {
    tint: (t) => PICK(CROWD, t),
    shirt_b: (t) => PICK(CROWD, twist(t)),
    shirt_c: (t) => PICK(CROWD, twist(t + 0.3)),
  },
  balloon: { tint: (t) => PICK(BALLOONS, t)[0], tint2: (t) => PICK(BALLOONS, t)[1] },
  flag: { leaf_cloth: (t) => PICK(CROWD, t) },
  // The track furniture says its colour where it is placed.
  fence: { tint: () => "#a87a48" },
  barrier: { tint: () => "#d5281e" },
};

/** Where the sails of the windmill turn, in the windmill's frame. */
const HUB: Vec3 = [2.9, 13.5, 0];

/** What is scenery, and which model each is. Chevrons to the left are the model mirrored. */
const ASSETS = new Map<string, Model>([
  ...Object.keys(MODELS.colors)
    .filter((m): m is Model => m in MODELS.colors)
    .filter((m) => !["banana", "kart", "kart_wheel", "mystery_box", "chevron"].includes(m))
    .map((m): [string, Model] => [m, m]),
  ["chevronL", "chevron"],
  ["chevronR", "chevron"],
]);

const surfaceOf = (part: string): Surface =>
  (["leaf", "window", "glow"] as const).find((s) => part.startsWith(s)) ?? "solid";

/** A part with a tint of its own is a group alone, as are sails; the rest go by surface. */
const groupOf = (model: Model, part: string): string =>
  part === "sails" || TINTS[model]?.[part] ? part : surfaceOf(part);

/** The mirror image of an unindexed geometry, its faces still outward. */
function mirrored(g: BufferGeometry): BufferGeometry {
  g.scale(1, 1, -1);
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name);
    // Two corners of every triangle change places, or it would face inward.
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < a.itemSize; k++) {
        const second = a.getComponent(i + 1, k);
        a.setComponent(i + 1, k, a.getComponent(i + 2, k));
        a.setComponent(i + 2, k, second);
      }
    }
  }
  return g;
}

/** Every shape the scenery is made of. The geometries are the caller's to dispose. */
export function shapes(): Shapes {
  const out: Shapes = new Map();
  for (const [name, model] of ASSETS) {
    const groups = new Map<string, { surface: Surface; parts: Array<BufferGeometry> }>();
    const box = new Box3();
    for (const [part, { geometry, color }] of MODELS.get(model)) {
      // The front of a model is +z, of an object in the race +x.
      let g = geometry.clone().rotateY(Math.PI / 2);
      if (name === "chevronL") {
        g = mirrored(g);
      }
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      // A tinted part is white: each copy brings its own colour.
      const { r, g: green, b } = new Color(TINTS[model]?.[part] ? "#ffffff" : color);
      const rgb = new Float32Array(g.getAttribute("position").count * 3);
      for (let i = 0; i < rgb.length; i += 3) {
        rgb.set([r, green, b], i);
      }
      g.setAttribute("color", new BufferAttribute(rgb, 3));
      if (part === "sails") {
        g.translate(-HUB[0], -HUB[1], -HUB[2]);
      }
      const key = groupOf(model, part);
      const group = groups.get(key) ?? { surface: surfaceOf(part), parts: [] };
      group.parts.push(g);
      groups.set(key, group);
    }
    const tall = box.getSize(new Vector3()).y;
    for (const [key, { surface, parts }] of groups) {
      const geometry = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      // How high each vertex is on its object, 0 at the bottom … 1 at the top.
      const pos = geometry.getAttribute("position");
      const rise = Array.from({ length: pos.count }, (_, i) =>
        Math.max(0, Math.min(1, (pos.getY(i) - box.min.y) / tall)),
      );
      geometry.setAttribute("rise", new Float32BufferAttribute(rise, 1));
      out.set(`${name}/${key}`, { geometry, surface });
    }
  }
  return out;
}

export interface Standing {
  at?: Vec3;
  size?: Vec3;
  yaw?: number;
  /** 0…1: which of its colours this copy has. */
  tint?: number;
  /** Colours of tinted parts given outright. */
  colors?: Record<string, Color | string>;
}

/** Adds all of one object. */
export function stand(add: AddPart, asset: string, how: Standing = {}): void {
  const { at = [0, 0, 0], size = [1, 1, 1], yaw = 0, tint = 0, colors = {} } = how;
  const model = ASSETS.get(asset)!;
  const groups = new Set([...MODELS.get(model).keys()].map((part) => groupOf(model, part)));
  for (const group of groups) {
    const color = colors[group] ?? TINTS[model]?.[group]?.(tint) ?? "#ffffff";
    const place: Vec3 = group === "sails" ? [at[0] + HUB[0], at[1] + HUB[1], at[2] + HUB[2]] : at;
    add(`${asset}/${group}`, place, size, color, yaw);
  }
}

/** How a kind's copies differ in size, by a second value from the tint. */
const TALL: Partial<Record<DecorKind, (t: number) => number>> = {
  pine: (t) => 0.9 + 0.35 * t,
  snowpine: (t) => 0.9 + 0.35 * t,
  round: (t) => 0.95 + 0.2 * t,
  poplar: (t) => 0.85 + 0.3 * t,
  birch: (t) => 0.9 + 0.2 * t,
  bushy: (t) => 0.9 + 0.2 * t,
  bush: (t) => 0.8 + 0.4 * t,
  scrub: (t) => 0.8 + 0.4 * t,
  cactus: (t) => 0.8 + 0.35 * t,
  palm: (t) => 0.9 + 0.25 * t,
  mesa: (t) => 0.6 + 0.45 * t,
  tower: (t) => (14 + 20 * t) / 24,
};

/** Kinds with no front, turned every which way. */
const TURNED: ReadonlySet<DecorKind> = new Set([
  "pine",
  "round",
  "poplar",
  "birch",
  "bushy",
  "bush",
  "flowers",
  "rock",
  "boulder",
  "snowrock",
  "snowpine",
  "scrub",
  "cactus",
  "palm",
  "ice",
]);

/** The parts of one decor object, in its own frame (scale and heading applied by the caller). */
export function decorParts(d: Decor, add: AddPart): void {
  const t2 = twist(d.tint);
  stand(add, d.kind, {
    at: d.kind === "balloon" ? [0, 26 + 22 * t2, 0] : undefined,
    size: [1, TALL[d.kind]?.(t2) ?? 1, 1],
    yaw: TURNED.has(d.kind) ? d.tint * 6 : 0,
    tint: d.tint,
  });
}
