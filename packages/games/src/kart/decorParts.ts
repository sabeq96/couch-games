import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  PlaneGeometry,
  Shape,
  TorusGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Decor } from "./decor.ts";
import { FENCE } from "./track.ts";

// Instanced scenery: every object is a set of parts; parts that share a shape share one draw call.

export type ShapeName =
  | "box"
  | "glow"
  | "window"
  | "banner"
  | "cyl"
  | "trunk"
  | "cones"
  | "blob"
  | "cluster"
  | "frond"
  | "flag"
  | "ball"
  | "goreA"
  | "goreB"
  | "barrier"
  | "chevronL"
  | "chevronR"
  | "rock"
  | "dots"
  | "bale"
  | "tyres"
  | "roof"
  | "tower"
  | "sails"
  | "facade"
  | "butte"
  | "point";

type Vec3 = readonly [number, number, number];

/** Adds one part: `at` and `size` in the object's frame (+x forward, +y up, +z right). */
export type AddPart = (
  shape: ShapeName,
  at: Vec3,
  size: Vec3,
  color: Color | string,
  yaw?: number,
) => void;

/** Moves `g` up so its lowest point is at y = 0. */
function base<T extends BufferGeometry>(g: T): T {
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox!.min.y, 0);
  return g;
}

function at(g: BufferGeometry, x: number, y: number, z: number): BufferGeometry {
  return g.translate(x, y, z);
}

/** A crown of leaves: a ball pushed in and out into lumps. */
const lump = (r: number, seed: number, detail = 1) => {
  const g = new IcosahedronGeometry(r, detail);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i) / r, pos.getY(i) / r, pos.getZ(i) / r];
    const k =
      1 +
      0.13 * Math.sin(x * 5 + seed) * Math.sin(y * 5.5 + seed * 2) * Math.sin(z * 5 + seed * 3) +
      0.07 * Math.sin(x * 11 + y * 9 + seed) * Math.sin(z * 12 - y * 7);
    pos.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  return g;
};

/** One tier of needles with a ragged hem that droops at the tips. */
const tier = (r: number, h: number, y: number, turn: number) => {
  const g = new ConeGeometry(r, h, 14).rotateY(turn);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const out = Math.hypot(pos.getX(i), pos.getZ(i)) / r;
    const point = Math.round((Math.atan2(pos.getZ(i), pos.getX(i)) + turn) * (7 / Math.PI));
    const k = point % 2 === 0 ? 1.12 : 0.74;
    if (out > 0.5) {
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) - (k - 0.9) * 0.9, pos.getZ(i) * k);
    }
  }
  return at(g, 0, y, 0);
};

export function shapes(): Record<ShapeName, BufferGeometry> {
  const box = base(new BoxGeometry(1, 1, 1));
  const cones = mergeGeometries([
    tier(2.3, 2, 0.8, 0),
    tier(1.95, 1.9, 1.9, 0.9),
    tier(1.55, 1.8, 3, 1.7),
    tier(1.15, 1.7, 4.1, 2.5),
    tier(0.75, 1.7, 5.2, 3.6),
  ]);
  const cluster = mergeGeometries([
    at(lump(0.75, 1, 2), 0, 0.75, 0),
    at(lump(0.6, 2), 0.62, 0.6, 0.3),
    at(lump(0.55, 3), -0.55, 0.65, 0.45),
    at(lump(0.55, 4), 0.1, 0.6, -0.65),
    at(lump(0.48, 5), 0.12, 1.3, 0.05),
  ]);
  const dots = mergeGeometries(
    Array.from({ length: 11 }, (_, i) => {
      const a = i * 2.4;
      const r = 0.3 + 0.6 * ((i * 0.37) % 1);
      return at(
        new IcosahedronGeometry(0.13, 0),
        Math.cos(a) * r,
        0.3 + (i % 3) * 0.06,
        Math.sin(a) * r,
      );
    }),
  );
  const bale = new CylinderGeometry(0.9, 0.9, 1.4, 12);
  bale.rotateX(Math.PI / 2);
  const tyres = mergeGeometries(
    [0, 1, 2].map((k) =>
      at(new TorusGeometry(0.45, 0.2, 6, 12).rotateX(Math.PI / 2), 0, 0.2 + k * 0.4, 0),
    ),
  );
  // Triangular prism, ridge along z, 1 × 1 × 1.
  const roofShape = new Shape();
  roofShape.moveTo(-0.5, 0);
  roofShape.lineTo(0.5, 0);
  roofShape.lineTo(0, 1);
  roofShape.closePath();
  const roof = new ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false });
  roof.translate(0, 0, -0.5);
  // Four sail blades in the y-z plane around the hub at the origin; they turn about x.
  const sails = mergeGeometries(
    [0, 1, 2, 3].map((k) =>
      at(new BoxGeometry(0.15, 8, 1.4), 0, 4.6, 0.5).rotateX((k * Math.PI) / 2),
    ),
  );
  // A drooping palm leaf along +x, folded down the middle.
  const frond = new BufferGeometry();
  const strip: Array<number> = [];
  const SEGMENTS = 5;
  for (let i = 0; i < SEGMENTS; i++) {
    const cut = (k: number) => {
      const u = k / SEGMENTS;
      const w = 0.42 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.7;
      const y = 0.35 * Math.sin(u * 2.2) - 0.75 * u * u;
      return { spine: [u, y, 0], left: [u, y - 0.3 * w, -w], right: [u, y - 0.3 * w, w] };
    };
    const [p, q] = [cut(i), cut(i + 1)];
    strip.push(
      ...p.spine,
      ...q.left,
      ...p.left,
      ...p.spine,
      ...q.spine,
      ...q.left,
      ...p.spine,
      ...p.right,
      ...q.right,
      ...p.spine,
      ...q.right,
      ...q.spine,
    );
  }
  frond.setAttribute("position", new Float32BufferAttribute(strip, 3));
  frond.computeVertexNormals();
  // Pennant along +x from the pole, in steps so the wind can bend it.
  const flag = new PlaneGeometry(1, 1, 6, 1).translate(0.5, 0.5, 0);
  const cloth = flag.getAttribute("position");
  for (let i = 0; i < cloth.count; i++) {
    const x = cloth.getX(i);
    cloth.setXYZ(i, x, 0.5 + (cloth.getY(i) - 0.5) * (1 - 0.55 * x), 0.12 * Math.sin(x * 6));
  }
  flag.computeVertexNormals();
  /** Every second panel of a hot-air balloon, 2 wide, with its mouth at y = 0. */
  const profile = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12;
    const r = u < 0.45 ? 0.16 + 0.84 * Math.sin((u / 0.45) * 1.571) ** 1.2 : 0;
    const top = Math.sqrt(Math.max(0, 1 - ((u - 0.45) / 0.55) ** 2));
    return new Vector2(u < 0.45 ? r : Math.max(top, 0.001), u * 2.3);
  });
  const gores = (odd: number) =>
    mergeGeometries(
      Array.from({ length: 6 }, (_, k) => {
        const slice = Math.PI / 6;
        return new LatheGeometry(profile, 2, (2 * k + odd) * slice, slice);
      }),
    );
  // Concrete race barrier, 1 × 1 × 1: wide foot, narrow top.
  const wall = new Shape();
  wall.moveTo(-0.5, 0);
  for (const [z, y] of [
    [0.5, 0],
    [0.5, 0.2],
    [0.24, 0.45],
    [0.17, 0.94],
    [0.1, 1],
    [-0.1, 1],
    [-0.17, 0.94],
    [-0.24, 0.45],
    [-0.5, 0.2],
  ]) {
    wall.lineTo(z, y);
  }
  wall.closePath();
  const barrier = new ExtrudeGeometry(wall, { depth: 1, bevelEnabled: false });
  barrier.translate(0, 0, -0.5).rotateY(Math.PI / 2);
  // The same board with its picture mirrored.
  const chevronL = box.clone();
  const uv = chevronL.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, 1 - uv.getX(i));
  }
  const all = {
    box,
    glow: box,
    window: box,
    banner: box,
    cyl: base(new CylinderGeometry(0.5, 0.5, 1, 8)),
    trunk: base(new CylinderGeometry(0.18, 0.3, 1, 6)),
    cones,
    blob: base(lump(1, 6, 2)),
    ball: base(new IcosahedronGeometry(1, 1)),
    flag,
    goreA: gores(0),
    goreB: gores(1),
    barrier,
    chevronL,
    chevronR: box,
    cluster,
    frond,
    rock: new IcosahedronGeometry(1, 0),
    dots,
    bale: base(bale),
    tyres,
    roof,
    tower: base(new CylinderGeometry(0.32, 0.5, 1, 8)),
    sails,
    facade: box,
    butte: base(new CylinderGeometry(0.36, 0.5, 1, 9)),
    // Square pyramid, 1 × 1 × 1.
    point: base(new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4)),
  };
  Object.values(all).forEach(addRise);
  return all;
}

/** Simpler stand-ins for the shapes with many triangles, seen from afar; null = too small to see. */
export function farShapes(): Partial<Record<ShapeName, BufferGeometry | null>> {
  const far = {
    cones: mergeGeometries([
      at(new ConeGeometry(2.1, 2.9, 6), 0, 1.3, 0),
      at(new ConeGeometry(1.6, 2.9, 6), 0, 3, 0),
      at(new ConeGeometry(0.95, 2.8, 6), 0, 4.9, 0),
    ]),
    blob: base(new IcosahedronGeometry(1, 1)),
    ball: base(new IcosahedronGeometry(1, 0)),
    cluster: mergeGeometries([
      at(new IcosahedronGeometry(0.78, 0), 0, 0.75, 0),
      at(new IcosahedronGeometry(0.62, 0), 0.62, 0.6, 0.3),
      at(new IcosahedronGeometry(0.58, 0), -0.55, 0.65, 0.45),
      at(new IcosahedronGeometry(0.58, 0), 0.1, 0.6, -0.65),
      at(new IcosahedronGeometry(0.5, 0), 0.12, 1.3, 0.05),
    ]),
    tyres: base(new CylinderGeometry(0.65, 0.65, 1.2, 8)),
    cyl: base(new CylinderGeometry(0.5, 0.5, 1, 5)),
    trunk: base(new CylinderGeometry(0.18, 0.3, 1, 4)),
  };
  Object.values(far).forEach(addRise);
  return { ...far, dots: null };
}

/** Notes for every vertex how high it is in its shape, 0 at the bottom … 1 at the top. */
function addRise(g: BufferGeometry): void {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const pos = g.getAttribute("position");
  const rise = Array.from({ length: pos.count }, (_, i) => (pos.getY(i) - min.y) / (max.y - min.y));
  g.setAttribute("rise", new Float32BufferAttribute(rise, 1));
}

const PICK = <T>(list: ReadonlyArray<T>, t: number): T =>
  list[Math.floor(t * list.length) % list.length];
const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);
/** A second, independent-looking 0…1 value from a tint. */
const twist = (t: number) => (t * 7.31) % 1;

const FLOWERS = ["#e8413a", "#f5d33f", "#f4f1ea", "#b45ad6", "#f08bc0", "#f08a2c"];
const WALLS = ["#f1e6cf", "#e8d7a8", "#f4f0e8", "#d9c3a5", "#c9d6d9"];
const CROWD = ["#e8413a", "#3fa7ff", "#ffd23f", "#f4f1ea", "#57d977", "#2a2a2e", "#f08a2c"];
const WINDOW = "#2c3a4a";
const ADOBE = ["#d9a066", "#cf8f5a", "#e2b27c"];
const BLOCKS = ["#c9b8a6", "#a9b4c0", "#b98d78", "#d8d2c6", "#8f9bab", "#c7a27c"];
const SHOPS = ["#c9533f", "#3f7fa8", "#d9a441", "#4f9468", "#8a5a9c"];
const SNOW = "#f4f8fc";
const SKIN = ["#f2c9a5", "#c98d62", "#8a5a3a", "#e5b088"];
const HAIR = ["#2a1d16", "#6b4226", "#d9b45a", "#e8413a", "#3f7fa8"];
const BALLOONS = [
  ["#f0483e", "#ffe9c4"],
  ["#ffb52e", "#3b6fd6"],
  ["#37b79a", "#fff3d6"],
  ["#c054d0", "#ffd23f"],
] as const;
const STONE = "#a8a69e";

/** The parts of one decor object, in its own frame (scale and heading applied by the caller). */
export function decorParts(d: Decor, add: AddPart): void {
  const t = d.tint;
  const t2 = twist(t);
  const F = FENCE.offset;
  switch (d.kind) {
    case "pine":
      add("trunk", [0, 0, 0], [1, 2.2, 1], "#5e4026");
      add("cones", [0, 1.4, 0], [1, 0.9 + 0.35 * t2, 1], mix("#2a6b33", "#4a8f46", t));
      return;
    case "round":
      add("trunk", [0, 0, 0], [1.1, 2.4, 1.1], "#6b4a2b");
      add(
        "blob",
        [0, 1.8, 0],
        [2.2, 1.9 + 0.5 * t2, 2.2],
        t > 0.88 ? mix("#c9772b", "#b5512a", t2) : mix("#3c8430", "#68ab38", t),
      );
      return;
    case "poplar":
      add("trunk", [0, 0, 0], [0.8, 2, 0.8], "#6b4a2b");
      add("blob", [0, 1.2, 0], [1.2, 3.8 + 1.2 * t2, 1.2], mix("#36792f", "#5aa03c", t));
      return;
    case "birch":
      add("trunk", [0, 0, 0], [0.7, 4.6, 0.7], "#ebe7dc");
      add(
        "cluster",
        [0, 3.6, 0],
        [1.6, 1.6 + 0.5 * t2, 1.6],
        t > 0.8 ? mix("#d9b83a", "#e0c75a", t2) : mix("#7dab3a", "#9fc04a", t),
      );
      return;
    case "bushy":
      add("trunk", [0, 0, 0], [1.3, 1.8, 1.3], "#5e4026");
      add("cluster", [0, 1.4, 0], [2.6, 2.2 + 0.4 * t2, 2.6], mix("#2c6c30", "#4d9138", t));
      return;
    case "bush":
      add("cluster", [0, -0.1, 0], [1.2, 0.8 + 0.3 * t2, 1.2], mix("#2f6a26", "#4f8d35", t));
      return;
    case "flowers":
      add("cluster", [0, -0.1, 0], [1.1, 0.25, 1.1], "#3b7a2c");
      add("dots", [0, 0, 0], [1, 1, 1], PICK(FLOWERS, t));
      return;
    case "rock":
      add("rock", [0, 0.25, 0], [1, 0.6, 0.9], mix("#7a7a76", "#a19b90", t), t * 6);
      return;
    case "haystack":
      add("bale", [0, 0, 0], [1, 1, 1], mix("#d8b54a", "#bf9433", t));
      return;
    case "tyres":
      add("tyres", [0, 0, 0], [1, 1, 1], t < 0.6 ? "#1e1e22" : t < 0.8 ? "#ececec" : "#d23a2f");
      return;
    case "house": {
      const trim = "#f6f1e6";
      const shutter = PICK(["#3f6f8a", "#7a3b3b", "#4f7a4a"], t2);
      add("box", [0, -1, 0], [6, 5.5, 8], PICK(WALLS, t));
      add("box", [0, -1, 0], [6.3, 1.5, 8.3], STONE);
      add("roof", [0, 4.4, 0], [7.4, 2.9, 9], mix("#a3402c", "#6b4a40", t2));
      add("box", [0, 4.3, 0], [6.6, 0.22, 8.9], trim);
      add("box", [-1.2, 5, 2.4], [0.8, 2.6, 0.8], "#8a4632");
      add("box", [-1.2, 7.5, 2.4], [1, 0.2, 1], "#5d534c");
      add("box", [3, 0, 0], [0.2, 2.5, 1.5], trim);
      add("box", [3.06, 0, 0], [0.12, 2.2, 1.1], "#5a3a22");
      add("box", [3.7, 2.7, 0], [1.6, 0.16, 2.2], "#8a4a34");
      add("box", [3.6, 0, 0], [1, 0.35, 1.9], STONE);
      for (const z of [-2.4, 2.4]) {
        for (const x of [-3.02, 3.02]) {
          add("box", [x * 0.995, 1.85, z], [0.12, 1.4, 1.5], trim);
          add("window", [x * 1.01, 2, z], [0.12, 1.1, 1.2], WINDOW);
          add("box", [x * 1.01, 1.9, z - 1], [0.12, 1.3, 0.5], shutter);
          add("box", [x * 1.01, 1.9, z + 1], [0.12, 1.3, 0.5], shutter);
        }
        add("box", [3.3, 1.5, z], [0.45, 0.3, 1.4], "#7a4f30");
        add("dots", [3.3, 1.55, z], [0.25, 0.9, 0.75], PICK(FLOWERS, t2));
      }
      for (const z of [-4.02, 4.02]) {
        add("box", [0, 1.85, z * 0.996], [1.5, 1.4, 0.12], trim);
        add("window", [0, 2, z * 1.005], [1.2, 1.1, 0.12], WINDOW);
      }
      return;
    }
    case "barn":
      add("box", [0, -1, 0], [8, 7, 12], mix("#9b2f24", "#7a2a20", t));
      add("roof", [0, 6, 0], [9, 3.6, 12.6], "#4a4a4e");
      add("box", [4.01, 0, 0], [0.12, 4.2, 4.4], "#5a2a1e");
      add("box", [4.03, 0, 0], [0.12, 4.2, 0.25], "#efe9dc");
      add("window", [4.02, 4.6, 0], [0.1, 1, 1.4], WINDOW);
      return;
    case "grandstand": {
      // Five tiers rising away from the track (−x), seats and a crowd, roof on posts.
      const depth = 1.6;
      const length = 32;
      for (let k = 0; k < 5; k++) {
        const x = 4 - (k + 0.5) * depth;
        const top = (k + 1) * 0.9;
        add("box", [x, -0.5, 0], [depth, top + 0.5, length], "#9a9a96");
        add("box", [x - 0.3, top, 0], [0.9, 0.3, length - 1], k % 2 === 0 ? "#2f5fb3" : "#d23a2f");
        for (let z = -length / 2 + 1; z < length / 2 - 0.5; z += 0.8) {
          const h = Math.abs(Math.sin(k * 12.9 + z * 78.2) * 43_758.5) % 1;
          if (h < 0.7) {
            add("box", [x - 0.3, top + 0.3, z], [0.42, 0.75, 0.42], PICK(CROWD, h / 0.7));
          }
        }
      }
      add("box", [4 - 5 * depth - 0.15, -0.5, 0], [0.3, 9.5, length], "#8a8a86");
      add("box", [-0.2, 9, 0], [10.5, 0.3, length + 1], "#e6e6e6");
      for (const z of [-length / 2, length / 2]) {
        add("cyl", [-4.2, 0, z], [0.3, 9, 0.3], "#cfd2d8");
        add("cyl", [3.4, 0, z], [0.3, 9, 0.3], "#cfd2d8");
      }
      return;
    }
    case "gantry": {
      const span = F + 1;
      for (const z of [-span, span]) {
        add("box", [0, 0, z], [0.6, 7.6, 0.6], "#cfd2d8");
      }
      add("box", [0, 7, 0], [0.8, 0.8, 2 * span + 0.6], "#cfd2d8");
      add("banner", [0, 5.5, 0], [0.3, 1.6, 2 * span - 0.6], "#ffffff");
      return;
    }
    case "windmill":
      add("tower", [0, -0.5, 0], [5.5, 14.5, 5.5], "#e9e4d8");
      add("roof", [0, 14, 0], [4.2, 3, 5.5], "#5b4a42", Math.PI / 2);
      add("box", [2.65, 0, 0], [0.12, 2.6, 1.4], "#5a3a22");
      add("sails", [2.6, 13.5, 0], [1, 1, 1], "#efe9dc");
      return;
    case "stones":
      // A ring of standing stones; pairs carry a lintel.
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * 2 * Math.PI;
        const h = k % 2 === 0 ? 3.4 : 3.2 + 0.4 * Math.sin(k * 5);
        add("box", [6.5 * Math.cos(a), -1, 6.5 * Math.sin(a)], [0.9, h + 1, 1.6], STONE, -a);
        if (k % 3 !== 2) {
          const m = a + Math.PI / 10;
          const at: Vec3 = [6.2 * Math.cos(m), 3.4, 6.2 * Math.sin(m)];
          add("box", at, [0.9, 0.7, 4.6], "#96948c", -m);
        }
      }
      add("box", [0, -0.5, 0], [2.4, 1.4, 1.3], "#96948c");
      return;
    case "church":
      add("box", [-2, -2, 0], [12, 8, 7], "#f1ece0");
      add("roof", [-2, 6, 0], [8, 4, 12.6], "#6b3a30", Math.PI / 2);
      add("box", [5.5, -2, 0], [4, 14, 4], "#f1ece0");
      add("point", [5.5, 12, 0], [4.8, 7, 4.8], "#4a5560");
      add("box", [7.55, 0, 0], [0.12, 3, 1.6], "#5a3a22");
      add("window", [7.52, 8, 0], [0.1, 1.8, 1], WINDOW);
      for (const x of [-6, -2, 2]) {
        for (const z of [-3.52, 3.52]) {
          add("window", [x, 1.6, z], [1, 2.4, 0.1], WINDOW);
        }
      }
      return;
    case "cactus": {
      const green = mix("#4c7a3a", "#6a9447", t);
      const h = 3 + 1.6 * t2;
      add("cyl", [0, -0.3, 0], [0.8, h + 0.3, 0.8], green);
      add("ball", [0, h - 0.35, 0], [0.4, 0.38, 0.4], green);
      for (const [z, y] of [
        [1, h * 0.35],
        [-1, h * 0.52],
      ]) {
        add("box", [0, y, z * 0.55], [0.45, 0.45, 1], green);
        add("cyl", [0, y, z], [0.5, 1.4, 0.5], green);
        add("ball", [0, y + 1.2, z], [0.25, 0.24, 0.25], green);
      }
      return;
    }
    case "palm": {
      const h = 5 + 1.5 * t2;
      add("trunk", [0, -0.2, 0], [0.9, h + 0.2, 0.9], "#8a6a45");
      const leaf = mix("#3f7f3a", "#6ea044", t);
      for (let k = 0; k < 9; k++) {
        const long = 2.7 + 0.5 * (k % 3);
        add("frond", [0, h - 0.35 + 0.12 * (k % 2), 0], [long, 2.1, 1.7], leaf, k * 0.698);
      }
      add("dots", [0, h - 0.7, 0], [0.5, 1.2, 0.5], "#7a4a22");
      return;
    }
    case "scrub":
      add("cluster", [0, -0.1, 0], [1, 0.6 + 0.3 * t2, 1], mix("#8d8a4a", "#a99a58", t));
      return;
    case "boulder":
      add("rock", [0, 0.25, 0], [1, 0.7, 0.9], mix("#b06a40", "#cf9560", t), t * 6);
      return;
    case "mesa": {
      const h = 12 + 9 * t2;
      add("butte", [0, -2, 0], [27, h * 0.35 + 2, 25], mix("#c0713f", "#b5623a", t));
      add("butte", [0, h * 0.35 - 0.1, 0], [19, h * 0.4, 17], mix("#cf8450", "#c2703f", t), 0.5);
      add("butte", [0, h * 0.75 - 0.2, 0], [14.5, h * 0.25, 13], mix("#d99a62", "#cf8450", t), 1);
      return;
    }
    case "pyramid":
      add("point", [0, -2, 0], [21, 16, 21], mix("#dcb570", "#d2a55e", t));
      add("point", [0, 9.95, 0], [5.4, 4.2, 5.4], "#f0d9a0");
      add("box", [8.2, -1, 0], [2.4, 4, 3], "#a87f45");
      add("box", [9.42, 0, 0], [0.1, 2.2, 1.4], "#33261a");
      return;
    case "obelisk":
      add("box", [0, -1, 0], [4, 1.8, 4], "#c9a063");
      add("box", [0, 0.8, 0], [2.9, 0.7, 2.9], "#d8b377");
      add("box", [0, 1.5, 0], [1.7, 10, 1.7], "#e0bf86");
      add("point", [0, 11.5, 0], [1.7, 1.9, 1.7], "#f5d36a");
      for (const y of [4, 6.5, 9]) {
        add("box", [0, y, 0], [1.76, 0.25, 1.76], "#a87f45");
      }
      return;
    case "adobe": {
      const wall = PICK(ADOBE, t);
      add("box", [0, -1.5, 0], [6, 5, 8], wall);
      add("box", [-0.8, 3.5, -1], [4, 2.6, 4.4], wall);
      add("box", [3, 0, 0.6], [0.12, 2.2, 1.2], "#5a3a22");
      for (const z of [-2.4, 2.9]) {
        add("window", [3.02, 1.7, z], [0.1, 0.9, 0.9], WINDOW);
      }
      add("window", [1.22, 4.4, -1], [0.1, 0.9, 0.9], WINDOW);
      for (let z = -3.2; z <= 3.3; z += 1.6) {
        add("box", [3.2, 2.9, z], [0.7, 0.2, 0.2], "#6b4a2b");
      }
      return;
    }
    case "snowpine": {
      const tall = 0.9 + 0.35 * t2;
      add("trunk", [0, 0, 0], [1, 2.2, 1], "#5e4026");
      add("cones", [0, 1.4, 0], [1, tall, 1], mix("#1f4a35", "#2f6447", t));
      // The same crown, slimmer and higher: only the upper slopes show white.
      add("cones", [0, 1.8, 0], [0.86, tall, 0.86], SNOW);
      return;
    }
    case "snowrock":
      add("rock", [0, 0.25, 0], [1, 0.6, 0.9], mix("#6f7780", "#8b939b", t), t * 6);
      add("rock", [0, 0.45, 0], [0.86, 0.5, 0.78], SNOW, t * 6);
      return;
    case "snowman":
      add("ball", [0, -0.15, 0], [0.8, 0.75, 0.8], SNOW);
      add("ball", [0, 1, 0], [0.58, 0.55, 0.58], SNOW);
      add("ball", [0, 1.85, 0], [0.4, 0.4, 0.4], SNOW);
      add("box", [0.52, 2.18, 0], [0.5, 0.12, 0.12], "#f0812c");
      for (const z of [-0.15, 0.15]) {
        add("box", [0.36, 2.34, z], [0.08, 0.09, 0.09], "#1e1e22");
      }
      add("cyl", [0, 1.78, 0], [0.95, 0.2, 0.95], PICK(CROWD, t));
      add("cyl", [0, 2.56, 0], [0.95, 0.08, 0.95], "#1e1e22");
      add("cyl", [0, 2.6, 0], [0.6, 0.5, 0.6], "#1e1e22");
      return;
    case "cabin":
      add("box", [0, -1.5, 0], [6, 4.6, 7.5], mix("#7a5230", "#5f3f26", t));
      add("roof", [0, 3, 0], [7.4, 3.2, 8.6], SNOW);
      add("box", [-1.2, 4, 2.2], [0.9, 2.8, 0.9], "#77716a");
      add("box", [-1.2, 6.8, 2.2], [1, 0.25, 1], SNOW);
      add("box", [3, 0, 0], [0.12, 2.1, 1.1], "#3c2616");
      for (const z of [-2.3, 2.3]) {
        add("window", [3.02, 1.1, z], [0.1, 1, 1.1], WINDOW);
        add("window", [-3.02, 1.1, z], [0.1, 1, 1.1], WINDOW);
      }
      return;
    case "ice": {
      // A crown of ice shards on a snowy mound.
      add("ball", [0, -1.4, 0], [6.4, 1.3, 6.4], SNOW);
      add("rock", [0, 6, 0], [1.9, 8, 1.9], "#a6e3ff", 0.4);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * 2 * Math.PI;
        const h = 3 + 1.8 * Math.abs(Math.sin(k * 4.1));
        const at: Vec3 = [3.6 * Math.cos(a), h * 0.7, 3.6 * Math.sin(a)];
        add("rock", at, [1.1, h, 1.1], k % 2 === 0 ? "#7fcdf5" : "#c4efff", k);
      }
      return;
    }
    case "tower": {
      const h = 14 + 20 * t2;
      const wall = PICK(BLOCKS, t);
      add("box", [0, -2, 0], [12, 5.4, 12], "#5b6068");
      add("facade", [0, 3.4, 0], [11, h, 11], wall);
      add("box", [0, 3.4 + h, 0], [11.4, 0.6, 11.4], "#5b6068");
      add("box", [-1.5, 4 + h, 1.5], [3.6, 2, 3], "#7b8088");
      if (t > 0.6) {
        add("cyl", [2.5, 4 + h, -2.5], [0.25, 6, 0.25], "#cfd2d8");
      }
      add("window", [6.02, 0.4, 0], [0.1, 2.2, 7], WINDOW);
      return;
    }
    case "shop": {
      const wall = PICK(BLOCKS, t2);
      add("box", [0, -2, 0], [8, 7.4, 10], wall);
      add("box", [0, 5.4, 0], [8.4, 0.5, 10.4], "#5b6068");
      add("box", [4.5, 2.6, 0], [1.4, 0.3, 9], PICK(SHOPS, t));
      add("box", [4.06, 3.4, 0], [0.12, 1.2, 6], PICK(SHOPS, t));
      add("window", [4.03, 0.5, 1.4], [0.1, 1.9, 5.4], WINDOW);
      add("box", [4.03, 0, -3], [0.12, 2.3, 1.2], "#3c2616");
      return;
    }
    case "fountain":
      add("cyl", [0, -1, 0], [10, 1.9, 10], "#c9c6bd");
      add("cyl", [0, 0.86, 0], [9, 0.1, 9], "#4fb4e0");
      add("cyl", [0, 0.8, 0], [1.4, 2.4, 1.4], "#c9c6bd");
      add("cyl", [0, 3, 0], [4.6, 0.5, 4.6], "#d8d5cc");
      add("cyl", [0, 3.46, 0], [4.1, 0.1, 4.1], "#4fb4e0");
      add("point", [0, 3.5, 0], [0.9, 3.4, 0.9], "#d8f3ff");
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * 2 * Math.PI;
        const at: Vec3 = [2.6 * Math.cos(a), 0.9, 2.6 * Math.sin(a)];
        add("cyl", at, [0.16, 2.4, 0.16], "#bfe9fb");
      }
      return;
    case "statue": {
      // A bronze driver holding up a cup.
      const bronze = "#c08a3e";
      add("box", [0, -1, 0], [5, 1.8, 5], "#b9b6ad");
      add("box", [0, 0.8, 0], [3, 2.6, 3], "#cfccc3");
      for (const z of [-0.45, 0.45]) {
        add("box", [0, 3.4, z], [0.7, 1.9, 0.6], bronze);
      }
      add("box", [0, 5.3, 0], [0.9, 1.9, 1.7], bronze);
      add("ball", [0, 7.3, 0], [0.65, 0.65, 0.65], bronze);
      add("box", [0, 6.4, 1.1], [0.45, 2.4, 0.45], bronze);
      add("box", [0, 5.4, -1.1], [0.45, 1.7, 0.45], bronze);
      add("cyl", [0, 8.8, 1.1], [0.3, 0.6, 0.3], "#ffd75a");
      add("ball", [0, 9.2, 1.1], [0.6, 0.6, 0.6], "#ffd75a");
      return;
    }
    case "flag":
      add("cyl", [0, -0.3, 0], [0.09, 5.8, 0.09], "#e8e8ec");
      add("ball", [0, 5.45, 0], [0.12, 0.12, 0.12], "#ffd75a");
      add("flag", [0, 3.9, 0], [2.3, 1.45, 1.6], PICK(CROWD, t), 0.6);
      return;
    case "chevronL":
    case "chevronR":
      for (const z of [-1.4, 1.4]) {
        add("cyl", [-0.08, -0.4, z], [0.14, 2.2, 0.14], "#8a8d94");
      }
      add(d.kind, [0, 1, 0], [0.12, 1.3, 3.9], "#ffffff");
      return;
    case "fans":
      // Spectators at the fence, some holding up a flag.
      for (let k = 0; k < 6; k++) {
        const r = Math.abs(Math.sin(t * 91 + k * 47.3) * 431.7) % 1;
        const [x, z] = [-0.9 * (k % 2) - 0.4 * r, (k - 2.5) * 0.72];
        const tall = 0.85 + 0.25 * r;
        const shirt = PICK(CROWD, r);
        add(
          "trunk",
          [x, 0, z],
          [0.75, 0.75 * tall, 0.75],
          PICK(["#2f3e5c", "#3a3a40", "#6b5a45"], r),
        );
        add("ball", [x, 0.6 * tall, z], [0.27, 0.42 * tall, 0.33], shirt);
        add("ball", [x, 1.38 * tall, z], [0.19, 0.21, 0.19], PICK(SKIN, twist(r)));
        add("ball", [x - 0.03, 1.55 * tall, z], [0.2, 0.15, 0.2], PICK(HAIR, twist(r + 0.3)));
        for (const s of [-1, 1]) {
          add("cyl", [x + 0.12, 1.15 * tall, z + s * 0.3], [0.1, 0.6, 0.1], shirt);
        }
        if (r > 0.6) {
          add("cyl", [x + 0.12, 1.6 * tall, z + 0.3], [0.04, 1, 0.04], "#e8e8ec");
          add("flag", [x + 0.12, 2.3 * tall, z + 0.3], [0.75, 0.5, 0.6], PICK(CROWD, r * 3), 1.2);
        }
      }
      return;
    case "stall": {
      const stripe = PICK(SHOPS, t);
      for (const x of [-1.5, 1.5]) {
        for (const z of [-1.9, 1.9]) {
          add("cyl", [x, -0.3, z], [0.12, 2.9, 0.12], "#e8e4da");
        }
      }
      for (let k = 0; k < 6; k++) {
        const color = k % 2 === 0 ? stripe : "#f6f1e6";
        add("roof", [0, 2.5, -1.83 + k * 0.732], [4, 1.1, 0.732], color);
      }
      add("box", [1.2, -0.3, 0], [0.7, 1.4, 3.7], "#9a6b40");
      add("box", [1.2, 1.08, 0], [0.95, 0.1, 3.9], "#c99a63");
      add("dots", [1.2, 0.9, 0], [0.35, 1, 1.5], PICK(FLOWERS, t2));
      add("glow", [1.6, 2.25, 0], [0.22, 0.3, 0.22], "#ffd75a");
      return;
    }
    case "balloon": {
      const y = 26 + 22 * t2;
      const colors = PICK(BALLOONS, t);
      add("goreA", [0, y, 0], [5.6, 6, 5.6], colors[0]);
      add("goreB", [0, y, 0], [5.6, 6, 5.6], colors[1]);
      add("glow", [0, y - 0.4, 0], [0.5, 0.6, 0.5], "#ffb04a");
      add("box", [0, y - 4, 0], [1.7, 1.4, 1.7], "#8a5a34");
      for (const [x, z] of [
        [-0.8, -0.8],
        [0.8, -0.8],
        [-0.8, 0.8],
        [0.8, 0.8],
      ]) {
        add("cyl", [x, y - 2.7, z], [0.06, 2.9, 0.06], "#5a3a22");
      }
      return;
    }
    case "car": {
      // Parked along the kerb: its length runs along z.
      const paint = PICK(["#d2433a", "#3f86c8", "#f0c040", "#e9ecef", "#3d9a72", "#33363d"], t);
      add("box", [0, 0.35, 0], [1.8, 0.65, 4], paint);
      add("box", [0, 0.95, -0.2], [1.6, 0.55, 2.1], "#22303e");
      add("box", [0, 1.45, -0.2], [1.5, 0.1, 1.8], paint);
      for (const x of [-0.8, 0.8]) {
        for (const z of [-1.25, 1.25]) {
          add("ball", [x, 0, z], [0.18, 0.36, 0.36], "#1b1b1f");
        }
        add("glow", [x * 0.75, 0.62, 2], [0.35, 0.18, 0.08], "#fff2c4");
        add("glow", [x * 0.75, 0.62, -2], [0.35, 0.16, 0.08], "#ff3322");
      }
      return;
    }
  }
}
