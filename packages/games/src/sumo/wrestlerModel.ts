import type { BufferGeometry } from "three";
import { Color, Float32BufferAttribute, Matrix4, Uint16BufferAttribute, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MODELS } from "./models.ts";
import { SUMO } from "./sumo.ts";

/**
 * A wrestler is a chunk of pineapple, about 2 m tall: forward +x, up +y, right +z, soles on y = 0.
 * Its parts are a model (`../assets/pineapple/`); all of it is one skinned geometry, so a wrestler
 * is one draw call.
 * Torso parts are modelled where they stand; limbs, head and ball round their own joint.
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
  strands: new Vector3(0.57, 0.6, 0),
  /** Middle of the ball, and what he turns about. */
  middle: new Vector3(0, 0.9, 0),
  hip: new Vector3(0, 0.6, 0.33),
  shoulder: new Vector3(-0.02, 1.36, 0.55),
  ankle: 0.12,
  thigh: 0.29,
  shin: 0.29,
  arm: 0.36,
  fore: 0.36,
  /** Where the tips of the leaves are above the head's joint. */
  top: 0.5,
  /** The ball with its belt. */
  ball: 0.865,
};

/** Who gives a vertex its colour: its own, or times the wrestler's skin or belt colour. */
const DYE = { none: 0, skin: 1, belt: 2 };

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

const step = (v: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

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
const torsoShade: Shade = (_x, y, z) =>
  (0.55 + 0.45 * step(y, 0.5, 0.92)) *
  (1 - 0.22 * step(Math.abs(z), 0.5, 0.68) * step(y, 1.0, 1.2) * (1 - step(y, 1.3, 1.45)));

type PartName = string;

/** Which bone each part of the model is on; a limb part is on the bone of both sides. */
const BONE_OF = {
  skin_torso: torsoWeights,
  rind_marks: torsoWeights,
  belt_waist: "hips",
  edge_waist: "hips",
  face: "chest",
  glint: "chest",
  cheek: "chest",
  leaves: "head",
  belt_strands: "strands",
  skin_ball: "ball",
  ball_marks: "ball",
  belt_ball: "ball",
  edge_ball: "ball",
} satisfies Record<PartName, BoneName | Weights>;
const LIMBS = {
  skin_arm: "arm",
  skin_fore: "fore",
  skin_thigh: "thigh",
  skin_shin: "shin",
  skin_foot: "foot",
} as const;

/** A part of the loaded model on its bone, dyed by its name. */
function fromModel(name: PartName, bone: BoneName | Weights): BufferGeometry {
  const { geometry, color } = MODELS.get("pineapple").get(name)!;
  // His front is +x.
  const g = geometry.clone().rotateY(Math.PI / 2);
  const dye = name.startsWith("skin_") ? DYE.skin : name.startsWith("belt_") ? DYE.belt : DYE.none;
  return part(g, bone, {
    dye,
    color: dye === DYE.none ? color : "#ffffff",
    shade: name === "skin_torso" ? torsoShade : undefined,
  });
}

function merge(parts: Array<BufferGeometry>): BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) {
    p.dispose();
  }
  return out;
}

/** All of him as one skinned geometry, from the loaded model. */
export function buildWrestlerBody(): BufferGeometry {
  return merge([
    ...Object.entries(BONE_OF).map(([name, bone]) => fromModel(name, bone)),
    ...Object.entries(LIMBS).flatMap(([name, limb]) =>
      (["L", "R"] as const).map((side) => fromModel(name, `${limb}${side}`)),
    ),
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
  const sides = [-2, -1, 0, 1, 2]; // fine enough for a bumpy outline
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
