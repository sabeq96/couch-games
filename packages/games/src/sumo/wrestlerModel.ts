import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SUMO } from "./sumo.ts";

/**
 * Sumo wrestler from primitives, about 2 m tall: forward +x, up +y, right +z, soles on y = 0.
 * All of him is one skinned geometry, so a wrestler is one draw call. Torso parts are modelled
 * where they stand; limbs, head and ball are modelled round their own joint.
 */
export const BONES = [
  "hips",
  "belly",
  "chest",
  "head",
  "strands",
  "ball",
  "armL",
  "foreL",
  "armR",
  "foreR",
  "thighL",
  "shinL",
  "footL",
  "thighR",
  "shinR",
  "footR",
] as const;
export type BoneName = (typeof BONES)[number];

/** The model is built for a radius of 0.9 m in the rules; everything about it is drawn this much bigger. */
export const BODY = SUMO.radius / 0.9;

/** Joints on the standing wrestler (m), and limb lengths. z is for the right side. */
export const RIG = {
  hips: new Vector3(0, 0.66, 0),
  belly: new Vector3(0.12, 0.92, 0),
  chest: new Vector3(0, 1.1, 0),
  head: new Vector3(0.07, 1.6, 0),
  strands: new Vector3(0.66, 0.6, 0),
  /** Middle of the ball, and what he turns about. */
  middle: new Vector3(0, 0.9, 0),
  hip: new Vector3(0, 0.6, 0.33),
  shoulder: new Vector3(-0.02, 1.36, 0.55),
  ankle: 0.12,
  thigh: 0.29,
  shin: 0.29,
  arm: 0.36,
  fore: 0.36,
  /** Topknot top above the head's joint. */
  top: 0.5,
  /** The ball with its belt. */
  ball: 0.865,
};

/** Who gives a vertex its colour: its own, or times the wrestler's skin or belt colour. */
const DYE = { none: 0, skin: 1, belt: 2 };
const HAIR = "#17141c";
const HAIR_SHINE = "#2b2735";

type Shade = (x: number, y: number, z: number) => number;
type Weights = (x: number, y: number, z: number) => Array<[BoneName, number]>;

interface Look {
  dye?: number;
  color?: string;
  /** Multiplies the colour: baked-in shadow in the folds. */
  shade?: Shade;
}

/** Gives every vertex its colour and its bones. */
function part(g: BufferGeometry, bone: BoneName | Weights, look: Look = {}): BufferGeometry {
  const { dye = DYE.skin, color = "#ffffff", shade } = look;
  const base = new Color(color);
  const pos = g.getAttribute("position");
  const n = pos.count;
  const rgb = new Float32Array(n * 3);
  const index = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const at = [pos.getX(i), pos.getY(i), pos.getZ(i)] as const;
    const k = shade ? shade(...at) : 1;
    // Shadow on skin is warm: it loses red last.
    const warm = dye === DYE.skin ? 1 - k : 0;
    rgb.set([base.r * (k + warm * 0.35), base.g * k, base.b * k], i * 3);
    const bones: Array<[BoneName, number]> = typeof bone === "string" ? [[bone, 1]] : bone(...at);
    bones.forEach(([name, w], j) => {
      index[i * 4 + j] = BONES.indexOf(name);
      weight[i * 4 + j] = w;
    });
  }
  g.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  g.setAttribute("dye", new Float32BufferAttribute(new Float32Array(n).fill(dye), 1));
  g.setAttribute("skinIndex", new Uint16BufferAttribute(index, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(weight, 4));
  g.deleteAttribute("uv");
  return g;
}

/** One level of a lofted body: half width, and how far it reaches forward and back. */
type Level = [y: number, side: number, front: number, back: number];

/** Skin through oval levels, bottom to top, closed at both ends. `sag` lowers the front. */
function loft(levels: Array<Level>, around: number, sag = 0): BufferGeometry {
  const at: Array<number> = [];
  const faces: Array<number> = [];
  for (const [y, side, front, back] of levels) {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * 2 * Math.PI;
      const c = Math.cos(a);
      at.push(c * (c > 0 ? front : back), y - sag * c, Math.sin(a) * side);
    }
  }
  for (let l = 0; l < levels.length - 1; l++) {
    for (let i = 0; i < around; i++) {
      const a = l * around + i;
      const b = l * around + ((i + 1) % around);
      faces.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const last = (levels.length - 1) * around;
  for (let i = 1; i < around - 1; i++) {
    faces.push(0, i, i + 1, last, last + i + 1, last + i);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(at, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function blob(
  [rx, ry, rz]: [number, number, number],
  [x, y, z]: [number, number, number],
  detail = 12,
): BufferGeometry {
  return new SphereGeometry(1, detail, Math.ceil(detail * 0.7))
    .scale(rx, ry, rz)
    .translate(x, y, z);
}

/** A limb half hanging from its joint: `r0` thick there, `r1` at `length`, `mid` in between. */
function limb(r0: number, mid: number, r1: number, length: number): BufferGeometry {
  const profile = [
    [0.001, -length - r1],
    [r1 * 0.75, -length - r1 * 0.66],
    [r1, -length],
    [mid, -length * 0.5],
    [r0, 0],
    [r0 * 0.75, r0 * 0.66],
    [0.001, r0],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(profile, 11);
}

const step = (v: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const TORSO: Array<Level> = [
  [0.42, 0.26, 0.2, 0.24],
  [0.48, 0.42, 0.36, 0.4],
  [0.58, 0.54, 0.5, 0.48],
  [0.7, 0.61, 0.6, 0.5],
  [0.8, 0.68, 0.71, 0.5],
  [0.9, 0.72, 0.79, 0.49],
  [1.0, 0.72, 0.79, 0.48],
  [1.07, 0.705, 0.735, 0.465],
  [1.1, 0.7, 0.705, 0.46],
  [1.13, 0.695, 0.675, 0.455],
  [1.19, 0.68, 0.62, 0.445],
  [1.26, 0.65, 0.555, 0.43],
  [1.33, 0.61, 0.48, 0.42],
  [1.41, 0.53, 0.38, 0.37],
  [1.49, 0.38, 0.27, 0.3],
  [1.56, 0.22, 0.18, 0.2],
];

/** 1 over the middle of either side of the chest. */
const pecs = (z: number) => Math.exp(-(((Math.abs(z) - 0.28) / 0.19) ** 2));

/** The heavy chest: two soft bulges resting on the belly. */
function torso(): BufferGeometry {
  const g = loft(TORSO, 48);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const bulge = 0.12 * pecs(z) * step(y, 1.03, 1.17) * (1 - step(y, 1.17, 1.46));
    if (x > 0) {
      pos.setX(i, x + bulge);
      pos.setY(i, y - 0.35 * bulge);
    }
  }
  g.computeVertexNormals();
  return g;
}

const torsoWeights: Weights = (x, y, z) => {
  const front = Math.max(0, x) / (Math.hypot(x, z) || 1);
  const belly = 0.9 * Math.sqrt(front) * step(y, 0.72, 0.88) * (1 - step(y, 1.05, 1.3));
  const chest = (1 - belly) * step(y, 0.85, 1.25);
  return [
    ["belly", belly],
    ["chest", chest],
    ["hips", 1 - belly - chest],
  ];
};

/** Darker in the crotch, under the belly and where the arms press on the sides. */
const torsoShade: Shade = (x, y, z) =>
  (0.55 + 0.45 * step(y, 0.5, 0.92)) *
  (1 - 0.22 * step(Math.abs(z), 0.5, 0.68) * step(y, 1.0, 1.2) * (1 - step(y, 1.3, 1.45))) *
  // The fold under the chest.
  (1 - (x > 0.3 ? 0.3 : 0) * pecs(z) * step(y, 0.98, 1.05) * (1 - step(y, 1.05, 1.14)));

/** The dark line between the two turns of the belt. */
const groove: Shade = (x, y) => (Math.abs(y + 0.05 * x - 0.69) < 0.012 ? 0.5 : 1);
const strap = (x: number, y: number, tilt: number): BufferGeometry =>
  new BoxGeometry(0.09, 0.34, 0.24).rotateZ(tilt).translate(x, y, 0);

function belt(): Array<BufferGeometry> {
  const dye = DYE.belt;
  // Wound round twice: a groove runs along the middle.
  const band = loft(
    [
      [0.52, 0.48, 0.46, 0.44],
      [0.525, 0.6, 0.6, 0.55],
      [0.56, 0.655, 0.67, 0.595],
      [0.675, 0.68, 0.7, 0.59],
      [0.69, 0.66, 0.685, 0.575],
      [0.705, 0.695, 0.72, 0.595],
      [0.8, 0.735, 0.785, 0.6],
      [0.845, 0.725, 0.775, 0.57],
      [0.85, 0.6, 0.6, 0.46],
    ],
    24,
    0.035,
  );
  return [
    part(band, "hips", { dye, shade: groove }),
    // Front: a flat knot over the band. Back: the big one, with two ears standing up.
    part(new BoxGeometry(0.12, 0.27, 0.34).rotateZ(-0.12).translate(0.75, 0.66, 0), "hips", {
      dye,
      shade: () => 0.86,
    }),
    part(blob([0.13, 0.13, 0.19], [-0.64, 0.74, 0], 8), "hips", { dye, shade: () => 0.9 }),
    ...[1, -1].map((s) =>
      part(
        new BoxGeometry(0.09, 0.3, 0.15)
          .rotateX(s * 0.75)
          .rotateZ(0.2)
          .translate(-0.67, 0.92, s * 0.15),
        "hips",
        { dye },
      ),
    ),
    // Between the legs and up between the buttocks.
    part(strap(0.42, 0.47, -0.75), "hips", { dye, shade: () => 0.7 }),
    part(strap(-0.52, 0.5, 0.45), "hips", { dye, shade: () => 0.75 }),
    // Hanging strands.
    ...[-2, -1, 0, 1, 2].map((i) =>
      part(
        new CylinderGeometry(0.024, 0.036, 0.36, 5)
          .translate(0, -0.18, 0)
          .rotateX(-i * 0.12)
          .rotateZ(0.1)
          .translate(0.05, 0, i * 0.075),
        "strands",
        { dye, shade: (_x, y) => (y < -0.3 ? 1.25 : 1) },
      ),
    ),
  ];
}

const both = (make: (side: number) => BufferGeometry): Array<BufferGeometry> => [1, -1].map(make);

function head(): Array<BufferGeometry> {
  const none = DYE.none;
  const own = (g: BufferGeometry, color: string) => part(g, "head", { dye: none, color });
  return [
    part(blob([0.25, 0.26, 0.25], [0, 0.08, 0], 14), "head"),
    // Jowls run straight into the chest: no neck.
    part(blob([0.24, 0.17, 0.3], [0.02, -0.04, 0], 14), "head", {
      shade: (_x, y) => 0.75 + 0.25 * step(y, -0.18, -0.02),
    }),
    ...both((s) => part(blob([0.05, 0.075, 0.035], [-0.02, 0.06, s * 0.265], 7), "head")),
    ...both((s) =>
      part(blob([0.05, 0.05, 0.075], [0.21, 0.01, s * 0.155], 8), "head", { color: "#ffc4b2" }),
    ),
    part(blob([0.055, 0.045, 0.055], [0.265, 0.055, 0], 8), "head", { color: "#ffd9cc" }),
    ...both((s) => own(blob([0.03, 0.042, 0.032], [0.235, 0.115, s * 0.095], 7), "#120d12")),
    // Heavy brows, pulled down in the middle.
    ...both((s) =>
      own(
        new BoxGeometry(0.05, 0.042, 0.15).rotateX(-s * 0.38).translate(0.235, 0.19, s * 0.105),
        HAIR,
      ),
    ),
    own(blob([0.03, 0.02, 0.06], [0.25, -0.035, 0], 7), "#5c1f22"),
    // Hair, combed back from a high forehead, and the topknot folded forward over it.
    own(
      new SphereGeometry(0.283, 14, 7, 0, 2 * Math.PI, 0, 1.62)
        .scale(1, 1, 1.02)
        .rotateZ(0.42)
        .translate(-0.012, 0.09, 0),
      HAIR,
    ),
    own(new CylinderGeometry(0.05, 0.085, 0.12, 8).translate(-0.09, 0.4, 0), HAIR),
    own(blob([0.17, 0.055, 0.085], [-0.01, 0.46, 0], 9), HAIR_SHINE),
    own(blob([0.075, 0.05, 0.1], [-0.16, 0.45, 0], 7), HAIR),
    part(
      new TorusGeometry(0.066, 0.028, 5, 9).rotateX(Math.PI / 2).translate(-0.09, 0.405, 0),
      "head",
      { dye: DYE.belt },
    ),
  ];
}

function limbs(): Array<BufferGeometry> {
  return (["L", "R"] as const).flatMap((side) => {
    const s = side === "R" ? 1 : -1;
    return [
      part(limb(0.21, 0.195, 0.15, RIG.arm), `arm${side}`, {
        shade: (_x, y) => 0.88 + 0.12 * step(Math.abs(y + 0.08), 0.02, 0.2),
      }),
      part(limb(0.135, 0.145, 0.1, RIG.fore - 0.08), `fore${side}`),
      part(blob([0.12, 0.12, 0.085], [0.01, -RIG.fore + 0.01, 0], 9), `fore${side}`),
      part(blob([0.05, 0.075, 0.045], [0.11, -RIG.fore + 0.06, -s * 0.02], 6), `fore${side}`),
      part(limb(0.3, 0.29, 0.22, RIG.thigh), `thigh${side}`, {
        shade: (_x, y) => 0.75 + 0.25 * step(-y, -0.05, 0.16),
      }),
      part(limb(0.19, 0.2, 0.14, RIG.shin - 0.03), `shin${side}`),
      part(blob([0.23, 0.1, 0.155], [0.07, -0.03, 0], 10), `foot${side}`, {
        shade: (_x, y) => 0.7 + 0.3 * step(y, -0.12, -0.03),
      }),
    ];
  });
}

const stripe = (half: number) =>
  new SphereGeometry(RIG.ball, 28, 4, 0, 2 * Math.PI, Math.PI / 2 - half, 2 * half);

/** Darker toward the hems of a stripe. */
const edge = (across: number, half: number) => (Math.abs(across) > half * 0.8 ? 0.7 : 1);

/** What he curls up into: skin with the belt round it both ways, so it reads from everywhere. */
function ball(): Array<BufferGeometry> {
  return [
    part(new SphereGeometry(0.83, 24, 16), "ball", {
      shade: (x, y) => (Math.abs(y) < 0.28 || Math.hypot(x, y) > 0.81 ? 0.85 : 1),
    }),
    part(stripe(0.24), "ball", { dye: DYE.belt, shade: (_x, y) => edge(y, 0.21) }),
    part(stripe(0.15).rotateX(Math.PI / 2), "ball", {
      dye: DYE.belt,
      shade: (_x, _y, z) => edge(z, 0.134),
    }),
  ];
}

function merge(parts: Array<BufferGeometry>): BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) {
    p.dispose();
  }
  return out;
}

export function buildWrestlerBody(): BufferGeometry {
  return merge([
    part(torso(), torsoWeights, { shade: torsoShade }),
    // Buttocks under the belt.
    ...[1, -1].map((s) =>
      part(blob([0.27, 0.25, 0.27], [-0.27, 0.53, s * 0.23]), "hips", {
        shade: (_x, y) => 0.75 + 0.25 * step(y, 0.3, 0.5),
      }),
    ),
    part(blob([0.02, 0.035, 0.03], [0.785, 0.95, 0], 6), "belly", {
      dye: DYE.none,
      color: "#6b3a2c",
    }),
    ...belt(),
    ...head(),
    ...limbs(),
    ...ball(),
  ]);
}

/** A point that may touch the floor, in the space of the bone at this index of `BONES`. */
export interface Extreme {
  bone: number;
  at: Vector3;
}

/** The outermost vertices of the parts on each bone, but for the ball: that is just a sphere. */
export function extremes(body: BufferGeometry): Array<Extreme> {
  const pos = body.getAttribute("position");
  const index = body.getAttribute("skinIndex");
  const weight = body.getAttribute("skinWeight");
  const inverses = boneInverses();
  const byBone = BONES.map((): Array<Vector3> => []);
  for (let i = 0; i < pos.count; i++) {
    let main = 0;
    for (let j = 1; j < 4; j++) {
      main = weight.getComponent(i, j) > weight.getComponent(i, main) ? j : main;
    }
    const bone = index.getComponent(i, main);
    byBone[bone].push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(inverses[bone]));
  }
  const sides = [-1, 0, 1];
  const ways = sides
    .flatMap((x) => sides.flatMap((y) => sides.map((z) => new Vector3(x, y, z))))
    .filter((d) => d.lengthSq() > 0);
  return byBone.flatMap((points, bone) => {
    if (BONES[bone] === "ball") {
      return [];
    }
    const outer = ways.map((d) => points.reduce((a, b) => (b.dot(d) > a.dot(d) ? b : a)));
    return [...new Set(outer)].map((at) => ({ bone, at }));
  });
}

/** Inverse of each bone's place at rest: only the torso parts are modelled away from their joint. */
export function boneInverses(): Array<Matrix4> {
  return BONES.map((name) => {
    const m = new Matrix4();
    if (name === "hips" || name === "belly" || name === "chest") {
      m.makeTranslation(RIG[name]).invert();
    }
    return m;
  });
}

/** Metal studs all over his trunk, where he stands: worn while the spikes last. */
export function buildStuds(): BufferGeometry {
  const up = new Vector3(0, 1, 0);
  const q = new Quaternion();
  const rows: Array<[y: number, side: number, front: number, back: number, count: number]> = [
    [1.06, 0.7, 0.75, 0.47, 9],
    [1.25, 0.66, 0.62, 0.43, 8],
    [1.43, 0.52, 0.38, 0.36, 6],
  ];
  return merge(
    rows.flatMap(([y, side, front, back, count], row) =>
      Array.from({ length: count }, (_, i) => {
        const a = ((i + (row % 2) / 2) / count) * 2 * Math.PI;
        const c = Math.cos(a);
        const out = new Vector3(c, 0.15 + row * 0.35, Math.sin(a)).normalize();
        return new ConeGeometry(0.1, 0.32, 6)
          .translate(0, 0.11, 0)
          .applyQuaternion(q.setFromUnitVectors(up, out))
          .translate(c * (c > 0 ? front : back), y, Math.sin(a) * side);
      }),
    ),
  );
}
