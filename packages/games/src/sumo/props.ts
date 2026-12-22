import type { BufferGeometry } from "three";
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Setting } from "./conditions.ts";
import type { PickupKind } from "./pickups.ts";
import { CLOUD_LEVEL } from "./settings.ts";
import { SUMO } from "./sumo.ts";

type Vec3 = readonly [number, number, number];
type Random = () => number;

interface Placing {
  at?: Vec3;
  /** Euler angles. */
  turn?: Vec3;
  size?: Vec3 | number;
  /** Light it gives off, as a multiple of its colour. */
  glow?: number;
}

/** Collects coloured primitives into one geometry, so a whole object or scene is one draw call. */
class Kit {
  private parts: Array<BufferGeometry> = [];

  add(
    shape: BufferGeometry,
    color: string | ((normal: Vector3) => string),
    how: Placing = {},
  ): this {
    const { at = [0, 0, 0], turn = [0, 0, 0], size = 1, glow = 0 } = how;
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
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
    part.computeVertexNormals(); // unindexed, so these are the faces' own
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

  build(): BufferGeometry {
    const whole = mergeGeometries(this.parts);
    for (const part of this.parts) {
      part.dispose();
    }
    return whole;
  }
}

/** Pushes corners in and out, the same for corners that meet. */
function roughen(g: BufferGeometry, amount: number, random: Random): BufferGeometry {
  const pos = g.getAttribute("position");
  const moved = new Map<string, Vector3>();
  const p = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const key = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
    let to = moved.get(key);
    if (!to) {
      const push = () => (random() - 0.5) * 2 * amount;
      to = p.clone().add(new Vector3(push(), push(), push()));
      moved.set(key, to);
    }
    pos.setXYZ(i, to.x, to.y, to.z);
  }
  return g;
}

// --- Drum -----------------------------------------------------------------------------------------

const DRUM_TALL = 1.69 * SUMO.drum.radius;

/** A standing taiko, as wide as the rules say, its foot at y = 0. */
export function drumGeometry(): BufferGeometry {
  const kit = new Kit();
  const wide = SUMO.drum.radius;
  const profile = [
    [0.8, 0.1],
    [0.93, 0.36],
    [0.96, 0.5],
    [0.93, 0.64],
    [0.8, 0.9],
  ].map(([r, y]) => new Vector2(r * wide, y * DRUM_TALL));
  let stave = 0;
  // Staves in two browns: each flat side of the barrel is one plank.
  kit.add(new LatheGeometry(profile, 20), (n) => {
    stave = Math.round((Math.atan2(n.z, n.x) / (2 * Math.PI)) * 20 + 20);
    return stave % 2 === 0 ? "#8e2a1c" : "#7a2116";
  });
  for (const y of [0.05, 0.95]) {
    kit.add(new CylinderGeometry(wide * 0.86, wide * 0.86, 0.1 * DRUM_TALL, 24), "#3a1712", {
      at: [0, y * DRUM_TALL, 0],
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * Math.PI;
      kit.add(new IcosahedronGeometry(0.069 * wide, 0), "#f0c25a", {
        at: [Math.cos(a) * wide * 0.87, y * DRUM_TALL, Math.sin(a) * wide * 0.87],
        glow: 0.15,
      });
    }
  }
  kit.add(new CylinderGeometry(wide * 0.76, wide * 0.8, 0.05, 24), "#f3e6c8", {
    at: [0, DRUM_TALL + 0.02, 0],
  });
  // Three commas chasing each other: the mark taiko carry.
  for (let i = 0; i < 3; i++) {
    kit.add(comma(), "#5a1410", {
      at: [0, DRUM_TALL + 0.052, 0],
      turn: [-Math.PI / 2, 0, (i / 3) * 2 * Math.PI],
      size: wide * 0.62,
    });
  }
  return kit.build();
}

function comma(): BufferGeometry {
  const shape = new Shape();
  const head = new Vector2(0, 0.45);
  shape.absarc(head.x, head.y, 0.3, Math.PI * 0.5, Math.PI * 1.6, false);
  shape.absarc(head.x, head.y, 0.3, Math.PI * 1.6, Math.PI * 2, false);
  // The tail follows the drum's edge.
  shape.absarc(0, 0, 0.62, Math.PI * 0.22, -Math.PI * 0.2, true);
  shape.absarc(0, 0, 0.86, -Math.PI * 0.12, Math.PI * 0.45, false);
  return new ShapeGeometry(shape, 8);
}

// --- Pickups --------------------------------------------------------------------------------------

/** Every pickup has its own outline; the colour of its light only backs it up. */
export const PICKUPS: Record<PickupKind, { beam: string; build: () => BufferGeometry }> = {
  /** Rice ball: a feast that makes him huge. */
  giant: {
    beam: "#ffb52e",
    build: () => {
      const shape = new Shape();
      const corner = 0.3;
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
        const [x, y] = [Math.cos(a) * 0.46, Math.sin(a) * 0.46];
        shape.absarc(x, y, corner, a - Math.PI / 3, a + Math.PI / 3, false);
      }
      const rice = new ExtrudeGeometry(shape, {
        depth: 0.3,
        bevelSize: 0.07,
        bevelThickness: 0.07,
        bevelSegments: 2,
        curveSegments: 5,
      });
      return new Kit()
        .add(rice, "#fffaf0", { at: [0, 0, -0.15], glow: 0.25 })
        .add(new BoxGeometry(0.56, 0.52, 0.5), "#14251c", { at: [0, -0.34, 0] })
        .build();
    },
  },
  /** Rings round a ball: a blast going outward. */
  shockwave: {
    beam: "#a56bff",
    build: () =>
      new Kit()
        .add(new IcosahedronGeometry(0.27, 1), "#ffffff", { glow: 1.1 })
        .add(new TorusGeometry(0.5, 0.065, 5, 28), "#b98aff", { glow: 0.9 })
        .add(new TorusGeometry(0.8, 0.085, 5, 32), "#8a4dff", { glow: 0.9 })
        .build(),
  },
  /** Iron ball full of spikes. */
  spikes: {
    beam: "#ff3b30",
    build: () => {
      const kit = new Kit().add(new IcosahedronGeometry(0.42, 1), "#4a4f5e");
      const ways = new IcosahedronGeometry(1, 0).getAttribute("position");
      const seen = new Set<string>();
      const way = new Vector3();
      const euler = new Euler();
      for (let i = 0; i < ways.count; i++) {
        way.fromBufferAttribute(ways, i);
        const key = way.toArray().map(Math.round).join() + way.x.toFixed(1);
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        euler.setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way));
        kit.add(new ConeGeometry(0.15, 0.52, 5), "#e8ecf5", {
          at: [way.x * 0.6, way.y * 0.6, way.z * 0.6],
          turn: [euler.x, euler.y, euler.z],
          glow: 0.2,
        });
      }
      return kit.build();
    },
  },
  /** Snow crystal with six arms. */
  ice: {
    beam: "#35d0ff",
    build: () => {
      const kit = new Kit().add(new CylinderGeometry(0.2, 0.2, 0.16, 6), "#ffffff", {
        turn: [Math.PI / 2, 0, 0],
        glow: 0.5,
      });
      const bar = (length: number, x: number, y: number, a: number) =>
        kit.add(new BoxGeometry(0.13, length, 0.14), "#9fe8ff", {
          at: [x, y, 0],
          turn: [0, 0, a],
          glow: 0.5,
        });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const [s, c] = [-Math.sin(a), Math.cos(a)];
        bar(0.85, s * 0.45, c * 0.45, a);
        for (const side of [-1, 1]) {
          const b = a + side * 0.9;
          bar(0.34, s * 0.55 - Math.sin(b) * 0.15, c * 0.55 + Math.cos(b) * 0.15, b);
        }
      }
      return kit.build();
    },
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

const facingUp =
  (up: string, side: string, from = 0.55) =>
  (n: Vector3) =>
    n.y > from ? up : side;

/** A rock standing in the clouds, its flat top at `y`. */
function islet(
  kit: Kit,
  [x, y, z]: Vec3,
  wide: number,
  top: string,
  rock: string,
  random: Random,
): void {
  const tall = y - BASE;
  kit.add(
    roughen(new CylinderGeometry(wide, wide * 1.15, tall, 9, 4), wide * 0.16, random),
    facingUp(top, rock),
    { at: [x, BASE + tall / 2, z], turn: [0, random() * 6, 0] },
  );
}

/** Torii: two leaning posts, a tie beam and a double lintel that curves up at its ends. */
function torii(
  kit: Kit,
  [x, y, z]: Vec3,
  half: number,
  foot: number,
  red: string,
  cap: (n: Vector3) => string,
): void {
  const thick = half * 0.1;
  const tall = y - foot;
  for (const side of [-1, 1]) {
    kit.add(new CylinderGeometry(thick * 0.85, thick * 1.15, tall, 12), red, {
      at: [x + side * (half + tall * 0.02), foot + tall / 2, z],
      turn: [0, 0, side * 0.04],
    });
    kit.add(new CylinderGeometry(thick * 1.25, thick * 1.25, thick * 0.9, 12), "#1c1220", {
      at: [x + side * half, y - thick * 0.25, z],
    });
  }
  kit.add(new BoxGeometry(half * 2.5, thick * 1.3, thick * 1.1), red, {
    at: [x, y - half * 0.42, z],
  });
  kit.add(new BoxGeometry(thick * 1.7, half * 0.36, thick * 0.9), "#2a1420", {
    at: [x, y - half * 0.18, z],
  });
  kit.add(new BoxGeometry(thick * 1.1, half * 0.26, thick * 1), "#f0b64a", {
    at: [x, y - half * 0.18, z],
    glow: 0.3,
  });
  const steps = 14;
  for (const [level, height, deep, color] of [
    [0, thick * 1.2, thick * 1.8, red],
    [thick * 1.15, thick * 0.8, thick * 2.7, cap],
  ] as const) {
    const long = half * (level === 0 ? 2.85 : 3.05);
    const beam = new BoxGeometry(long, height, deep, steps, 1, 1);
    const pos = beam.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / (long / 2);
      pos.setY(i, pos.getY(i) + half * 0.16 * Math.abs(u) ** 3);
    }
    kit.add(beam, color, { at: [x, y + height / 2 + level, z] });
  }
}

/** Rounded crown of leaves in clumps, on a bent trunk. Foot at y = 0. */
function leafTree(light: string, dark: string, random: Random): BufferGeometry {
  const kit = new Kit();
  kit.add(new CylinderGeometry(0.12, 0.26, 1.7, 6), "#3d2430", {
    at: [0, 0.8, 0],
    turn: [0, 0, 0.16],
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = i === 0 ? 0 : 0.95;
    kit.add(
      roughen(new IcosahedronGeometry(0.72 + 0.3 * random(), 1), 0.1, random),
      facingUp(light, dark, 0.15),
      {
        at: [Math.cos(a) * r - 0.2, 2.1 + 0.5 * random() - 0.3 * r, Math.sin(a) * r],
        size: [1, 0.7, 1],
      },
    );
  }
  return kit.build();
}

function pine(snowy: string, green: string): BufferGeometry {
  const kit = new Kit().add(new CylinderGeometry(0.12, 0.2, 1, 6), "#3a2a2c", { at: [0, 0.4, 0] });
  for (const [r, h, y] of [
    [1.15, 1.5, 1.2],
    [0.9, 1.35, 2.05],
    [0.6, 1.2, 2.9],
  ]) {
    kit.add(new ConeGeometry(r, h, 8), green, { at: [0, y, 0] });
    // Snow lies on the upper half of every tier.
    kit.add(new ConeGeometry(r * 0.74, h * 0.7, 8), snowy, { at: [0, y + h * 0.19, 0] });
  }
  return kit.build();
}

/** Stone lantern with a lit window. */
function stoneLantern(stone: string, flame: string): BufferGeometry {
  return new Kit()
    .add(new CylinderGeometry(0.38, 0.45, 0.2, 6), stone, { at: [0, 0.1, 0] })
    .add(new CylinderGeometry(0.15, 0.18, 0.9, 6), stone, { at: [0, 0.6, 0] })
    .add(new CylinderGeometry(0.4, 0.25, 0.18, 6), stone, { at: [0, 1.1, 0] })
    .add(new CylinderGeometry(0.4, 0.3, 0.5, 6), flame, { at: [0, 1.4, 0], glow: 2.4 })
    .add(new ConeGeometry(0.44, 0.4, 6), stone, { at: [0, 1.85, 0] })
    .build();
}

function sunset(random: Random): Scenery {
  const kit = new Kit();
  const rock = "#7a4656";
  const moss = "#8a5a52";
  torii(kit, [0, -1.1, -17.5], 6.6, BASE, "#d8351c", facingUp("#4a2a44", "#2a1830"));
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
      { geometry: leafTree("#c4483f", "#6e2240", random), spots, sway: false },
      { geometry: stoneLantern("#8d7480", "#ffb04a"), spots: lamps, sway: false },
    ],
  };
}

/** Radius of a paper lantern, `t` = 0…1 of the way down. */
const bulge = (t: number) => 0.2 + 0.26 * Math.sin(Math.PI * (0.12 + 0.76 * t));

/** Paper lantern hanging from y = 0. */
function paperLantern(): BufferGeometry {
  const kit = new Kit().add(new CylinderGeometry(0.02, 0.02, 0.3, 4), "#1a1420", {
    at: [0, -0.1, 0],
  });
  // Ribs: alternating bands, hottest in the middle where the flame is.
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const [a, b] = [i / bands, (i + 1) / bands];
    kit.add(
      new CylinderGeometry(bulge(a), bulge(b), 0.8 / bands, 10, 1, true),
      i % 2 ? "#ff7a24" : "#ff9238",
      {
        at: [0, -0.3 - 0.8 * ((a + b) / 2), 0],
        glow: 1.1 + 1.1 * Math.sin(Math.PI * ((a + b) / 2)),
      },
    );
  }
  for (const y of [-0.27, -1.13]) {
    kit.add(new CylinderGeometry(0.21, 0.21, 0.08, 10), "#1a1420", { at: [0, y, 0] });
  }
  return kit.build();
}

/** Square roof with raised corners. */
function roof(wide: number, tall: number): BufferGeometry {
  const g = new CylinderGeometry(wide * 0.3, wide, tall, 4, 3).rotateY(Math.PI / 4);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const down = 0.5 - pos.getY(i) / tall; // 0 at the ridge, 1 at the eaves
    const sag = 1 - 0.22 * Math.sin(Math.PI * down);
    pos.setXYZ(i, pos.getX(i) * sag, pos.getY(i) + 0.12 * wide * down ** 3, pos.getZ(i) * sag);
  }
  return g;
}

/** Thin rod between two points. */
function beam(kit: Kit, from: Vector3, to: Vector3, thick: number, color: string): void {
  const way = to.clone().sub(from);
  const long = way.length();
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.normalize()),
  );
  const mid = from.clone().add(to).multiplyScalar(0.5);
  kit.add(new CylinderGeometry(thick, thick, long, 4), color, {
    at: [mid.x, mid.y, mid.z],
    turn: [turn.x, turn.y, turn.z],
  });
}

function pagoda(kit: Kit, [x, y, z]: Vec3, wide: number, floors: number, turn: number): void {
  for (let i = 0; i < floors; i++) {
    const w = wide * (1 - i * 0.16);
    const floor = y + i * wide * 0.62;
    kit.add(new BoxGeometry(w * 1.05, wide * 0.4, w * 1.05), "#7a2a2c", {
      at: [x, floor, z],
      turn: [0, turn, 0],
    });
    kit.add(new BoxGeometry(w * 0.8, wide * 0.22, w * 1.07), "#ffb255", {
      at: [x, floor, z],
      turn: [0, turn, 0],
      glow: 1.5,
    });
    kit.add(new BoxGeometry(w * 1.07, wide * 0.22, w * 0.8), "#ffb255", {
      at: [x, floor, z],
      turn: [0, turn, 0],
      glow: 1.5,
    });
    const roofAt = floor + wide * 0.36;
    kit.add(roof(w * 1.15, wide * 0.36), "#4a5a9a", { at: [x, roofAt, z], turn: [0, turn, 0] });
    // Light ridges down to the corners, each ending in a small lamp.
    for (let k = 0; k < 4; k++) {
      const a = turn + Math.PI / 4 + (k * Math.PI) / 2;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const top = new Vector3(x + dx * w * 0.34, roofAt + wide * 0.2, z + dz * w * 0.34);
      const low = new Vector3(x + dx * w * 1.16, roofAt - wide * 0.03, z + dz * w * 1.16);
      beam(kit, top, low, 0.09, "#a9a4c4");
      kit.add(new IcosahedronGeometry(0.2, 1), "#ff9238", { at: [low.x, low.y, low.z], glow: 2 });
    }
  }
  const top = y + floors * wide * 0.62;
  kit.add(new ConeGeometry(wide * 0.07, wide * 0.7, 6), "#e0a84a", {
    at: [x, top + wide * 0.1, z],
    glow: 0.4,
  });
}

function lanterns(random: Random): Scenery {
  const kit = new Kit();
  pagoda(kit, [-23, -8, -19], 5.4, 2, 0.5);
  pagoda(kit, [22.5, -8.4, -17], 4.6, 2, -0.4);
  pagoda(kit, [6, -9.6, -27], 5, 2, 0.1);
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
    kit.add(new CylinderGeometry(0.13, 0.2, tall, 7), "#7c2f2a", { at: [x, BASE + tall / 2, z] });
    kit.add(new ConeGeometry(0.32, 0.35, 7), "#e0a84a", { at: [x, y + 0.15, z], glow: 0.3 });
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
      beam(kit, at(k / links), at((k + 1) / links), 0.025, "#c98a50");
    }
    for (let k = 0; k < count; k++) {
      const p = at((k + 0.5) / count);
      hung.push({ at: [p.x, p.y, p.z], turn: random() * 6, size: 0.9 + 0.25 * random() });
    }
  });
  return { fixed: kit.build(), repeats: [{ geometry: paperLantern(), spots: hung, sway: true }] };
}

/** A mountain top breaking through the clouds, snow wherever it is not too steep. */
function peak(kit: Kit, [x, y, z]: Vec3, wide: number, random: Random): void {
  const tall = y - BASE;
  const cone = new ConeGeometry(wide, tall, 11, 7);
  const pos = cone.getAttribute("position");
  // Ridges run down from the summit.
  for (let i = 0; i < pos.count; i++) {
    const [px, pz] = [pos.getX(i), pos.getZ(i)];
    const a = Math.round((Math.atan2(pz, px) / (2 * Math.PI)) * 11);
    const ridge = a % 2 === 0 ? 1.12 : 0.86;
    pos.setX(i, px * ridge);
    pos.setZ(i, pz * ridge);
  }
  kit.add(roughen(cone, wide * 0.045, random), facingUp("#f4f9ff", "#6f86ab", 0.36), {
    at: [x, BASE + tall / 2, z],
    turn: [0, random() * 6, 0],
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
    islet(kit, [x, y, z], wide, "#f1f7ff", "#5a6c8c", random);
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
  torii(kit, [11.5, -0.6, -17.5], 2.6, BASE, "#d8351c", facingUp("#f4f9ff", "#2a2438", 0.5));
  return {
    fixed: kit.build(),
    repeats: [
      { geometry: pine("#f4f9ff", "#2f5a5c"), spots: trees, sway: false },
      { geometry: stoneLantern("#a9b6c8", "#ffb04a"), spots: lamps, sway: false },
    ],
  };
}

/** Loose piece of ground. */
export function chunkGeometry(color: string): BufferGeometry {
  return new Kit().add(new IcosahedronGeometry(0.3, 0), color).build();
}
