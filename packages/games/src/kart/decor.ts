import type { Setting } from "./conditions.ts";
import type { Vec2 } from "./track.ts";
import { FENCE, GORGE, JUMPS, TRACK_BOUNDS, locate, offset, turnAt } from "./track.ts";

export type DecorKind =
  | "pine"
  | "round"
  | "poplar"
  | "birch"
  | "bushy"
  | "bush"
  | "flowers"
  | "rock"
  | "house"
  | "barn"
  | "haystack"
  | "tyres"
  | "grandstand"
  | "gantry"
  | "windmill"
  | "stones"
  | "church"
  | "cactus"
  | "palm"
  | "scrub"
  | "boulder"
  | "mesa"
  | "pyramid"
  | "obelisk"
  | "adobe"
  | "snowpine"
  | "snowrock"
  | "snowman"
  | "cabin"
  | "ice"
  | "tower"
  | "shop"
  | "fountain"
  | "statue"
  | "flag"
  | "chevronL"
  | "chevronR"
  | "fans"
  | "stall"
  | "balloon"
  | "car";

export const TREE_KINDS: ReadonlyArray<DecorKind> = ["pine", "round", "poplar", "birch", "bushy"];

/** A purely decorative object; `heading` is the way it faces, `tint` (0…1) varies its colour. */
export interface Decor {
  kind: DecorKind;
  pos: Vec2;
  heading: number;
  scale: number;
  tint: number;
}

/** Ground radius (m, at scale 1) of the big kinds; other objects keep clear of it. */
export const FOOTPRINT: Partial<Record<DecorKind, number>> = {
  house: 6,
  barn: 8,
  haystack: 1.5,
  grandstand: 17,
  windmill: 6,
  stones: 8,
  church: 10,
  mesa: 14,
  pyramid: 15,
  obelisk: 4,
  adobe: 6,
  cabin: 6,
  ice: 7,
  tower: 9,
  shop: 7,
  fountain: 6,
  statue: 4,
  stall: 2.6,
  car: 2.2,
};

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// Hand-placed set pieces at (along, lateral) spots.
const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [420, 485],
  [565, 585],
  [595, 615],
  [890, 955],
];

/** True within `room` m of the gorge under a jump. */
export function nearGorge(along: number, lateral: number, room: number): boolean {
  return JUMPS.some(
    (j) =>
      along > j.along - room &&
      along < j.along + j.gap + room &&
      Math.abs(lateral) < GORGE.half + room,
  );
}

/** A piece at `along`, `lateral`, facing the road unless `turn` (rad) is added. */
type Piece = readonly [
  kind: DecorKind,
  along: number,
  lateral: number,
  scale?: number,
  turn?: number,
];

const farm = (along: number, lateral: number): Array<Piece> => {
  const s = Math.sign(lateral);
  return [
    ["house", along, lateral],
    ["barn", along + 16, lateral + s * 4],
    ["haystack", along - 11, lateral - s * 2],
    ["haystack", along - 9, lateral + s * 6],
    ["haystack", along + 6, lateral + s * 12],
  ];
};

/** Scatter `count` of `kinds`, `scale` range, at least `clear` and at most `reach` m from the centre line. */
interface Scatter {
  kinds: ReadonlyArray<DecorKind>;
  count: number;
  scale: readonly [number, number];
  clear?: number;
  reach?: number;
  /** Face the nearest road instead of a random way. */
  facing?: boolean;
  /** Stand together in groves with clearings between them. */
  groves?: boolean;
}

/** Trees stand beyond the reach of a chase camera behind a kart at the fence. */
const TALL = FENCE.offset + 6;

/** How likely a tree grows at (x, y): groves about 40 m across. */
const grove = (x: number, y: number) =>
  0.5 + 0.7 * Math.sin(x * 0.075 + 1.7 * Math.cos(y * 0.04)) * Math.sin(y * 0.083 + x * 0.013);

const BALLOONS: ReadonlyArray<Piece> = [
  ["balloon", 175, -62],
  ["balloon", 290, 48, 0.8],
  ["balloon", 500, -58, 1.1],
  ["balloon", 760, -70, 0.9],
  ["balloon", 1000, 60],
];

/** Spectators and their stalls, wherever there is room by the fence. */
const VISITORS: ReadonlyArray<Scatter> = [
  { kinds: ["stall"], count: 16, scale: [0.95, 1.1], reach: FENCE.offset + 9, facing: true },
  { kinds: ["fans"], count: 70, scale: [0.95, 1.1], reach: FENCE.offset + 6, facing: true },
];

/**
 * Landmark spots: straight ahead at the end of the start straight, inside the sweeper, inside the
 * back straight and inside the west side.
 */
const LAYOUT: Record<Setting, { pieces: Array<Piece>; scatter: Array<Scatter> }> = {
  meadow: {
    pieces: [
      ...BALLOONS,
      ["windmill", 700, -50, 1.5],
      ["stones", 240, 34, 1.2],
      ...farm(150, -45),
      ...farm(320, -40),
      ...farm(815, -45),
      // The village.
      ["church", 1030, 46],
      ["house", 1012, 30],
      ["house", 1052, 28, 0.9],
      ["house", 1078, 34, 1.1],
      ["house", 1062, 48],
    ],
    scatter: [
      { kinds: TREE_KINDS, count: 900, scale: [0.7, 1.5], clear: TALL, groves: true },
      { kinds: ["bush"], count: 320, scale: [0.6, 1.3] },
      { kinds: ["flowers"], count: 130, scale: [0.8, 1.6] },
      { kinds: ["flowers"], count: 130, scale: [0.8, 1.6], reach: 22 },
      { kinds: ["rock"], count: 40, scale: [1.2, 2.1] },
    ],
  },
  desert: {
    pieces: [
      ...BALLOONS,
      ["pyramid", 175, -45, 1.3],
      ["pyramid", 690, 62, 1.6],
      ["pyramid", 730, 48, 0.8],
      ["obelisk", 240, 30, 1.2],
      ["obelisk", 1030, 30],
      ["adobe", 800, -34],
      ["adobe", 818, -38, 0.9],
      ["adobe", 836, -34, 1.1],
      ["adobe", 1070, -34],
      ["adobe", 1050, -38],
    ],
    scatter: [
      { kinds: ["mesa"], count: 14, scale: [0.7, 1.4], clear: 28 },
      { kinds: ["cactus"], count: 260, scale: [0.7, 1.4], clear: TALL },
      { kinds: ["palm"], count: 150, scale: [0.8, 1.4], clear: TALL, reach: 45, groves: true },
      { kinds: ["scrub"], count: 300, scale: [0.6, 1.2] },
      { kinds: ["boulder"], count: 150, scale: [0.8, 2.6] },
    ],
  },
  snow: {
    pieces: [
      ["ice", 240, 32, 1.2],
      ["ice", 175, -36],
      ["cabin", 320, -32],
      ["cabin", 340, -36, 0.9],
      ["cabin", 800, -34],
      ["cabin", 822, -38, 1.1],
      ["cabin", 1030, 34],
      ["cabin", 1050, 38, 0.9],
      ["cabin", 1012, 40, 1.1],
    ],
    scatter: [
      { kinds: ["snowpine"], count: 850, scale: [0.7, 1.7], clear: TALL, groves: true },
      { kinds: ["snowman"], count: 26, scale: [0.9, 1.4], reach: 24 },
      { kinds: ["snowrock"], count: 160, scale: [0.8, 2.2] },
    ],
  },
  city: {
    pieces: [
      ["statue", 175, -30, 1.4],
      ["fountain", 240, 28, 1.2],
      ["statue", 700, 26],
      ["fountain", 1030, 28],
    ],
    scatter: [
      { kinds: ["tower"], count: 60, scale: [0.8, 1.25], reach: 52, facing: true },
      { kinds: ["shop"], count: 40, scale: [0.9, 1.1], reach: 32, facing: true },
      { kinds: ["car"], count: 60, scale: [0.95, 1.1], reach: 18, facing: true },
      { kinds: ["round", "poplar", "bushy"], count: 330, scale: [0.6, 1.1], clear: TALL },
      { kinds: ["bush"], count: 200, scale: [0.6, 1], reach: 24 },
      { kinds: ["flowers"], count: 90, scale: [0.8, 1.4], reach: 22 },
    ],
  },
};

function build(setting: Setting): Array<Decor> {
  const random = mulberry32(7);
  const out: Array<Decor> = [];
  const put = (kind: DecorKind, along: number, lateral: number, heading: number, scale = 1) => {
    const pose = offset(along, lateral);
    out.push({ kind, pos: pose.pos, heading: pose.heading + heading, scale, tint: random() });
  };
  put("gantry", 0, 0, 0);
  put("grandstand", 0, -(FENCE.offset + 9), Math.PI / 2);
  for (const [from, to] of CORNERS) {
    for (let a = from; a <= to; a += 5) {
      put("tyres", a, -Math.sign(turnAt(a)) * (FENCE.offset + 3), random() * Math.PI);
    }
    // Boards behind the tyres point the way round, facing the karts that come in.
    for (let a = from; a <= to; a += 9) {
      const way = Math.sign(turnAt(a));
      put(way > 0 ? "chevronR" : "chevronL", a, -way * (FENCE.offset + 4.6), Math.PI - way * 0.5);
    }
  }
  for (let a = 24; a <= 132; a += 12) {
    put("flag", a, FENCE.offset + 2.2, 0);
    put("flag", a, -(FENCE.offset + 2.2), 0);
  }
  const { pieces, scatter } = LAYOUT[setting];
  for (const [kind, along, lateral, scale, turn = 0] of pieces) {
    put(kind, along, lateral, (-Math.sign(lateral) * Math.PI) / 2 + turn, scale);
  }

  const big = out.filter((d) => FOOTPRINT[d.kind] !== undefined);
  const margin = 60;
  const b = TRACK_BOUNDS;
  const minX = b.minX - margin;
  const minY = b.minY - margin;
  const spanX = b.maxX + margin - minX;
  const spanY = b.maxY + margin - minY;
  for (const s of [...VISITORS, ...scatter]) {
    const { clear = FENCE.offset + 3, reach = Infinity } = s;
    let placed = 0;
    // The tries are capped: a crowded band simply ends up with fewer pieces.
    for (let tries = 0; placed < s.count && tries < s.count * 60; tries++) {
      const pos = { x: minX + random() * spanX, y: minY + random() * spanY };
      const kind = s.kinds[Math.floor(random() * s.kinds.length)];
      const scale = s.scale[0] + random() * (s.scale[1] - s.scale[0]);
      const radius = (FOOTPRINT[kind] ?? 0) * scale;
      const { along, lateral } = locate(pos);
      const distance = Math.abs(lateral);
      const free = big.every(
        (d) =>
          Math.hypot(d.pos.x - pos.x, d.pos.y - pos.y) >
          FOOTPRINT[d.kind]! * d.scale + Math.max(2, radius),
      );
      if (
        distance < clear + radius ||
        distance > reach ||
        !free ||
        (s.groves === true && random() > grove(pos.x, pos.y)) ||
        nearGorge(along, lateral, 4 + radius)
      ) {
        continue;
      }
      const toRoad = offset(along, 0).heading - (Math.sign(lateral) * Math.PI) / 2;
      const d: Decor = {
        kind,
        pos,
        heading: s.facing ? toRoad : random() * 2 * Math.PI,
        scale,
        tint: random(),
      };
      out.push(d);
      if (radius > 0) {
        big.push(d);
      }
      placed++;
    }
  }
  return out;
}

const built = new Map<Setting, ReadonlyArray<Decor>>();

/** All scenery of a setting, the same every time; none of it is solid. Built on first use. */
export function decorFor(setting: Setting): ReadonlyArray<Decor> {
  const decor = built.get(setting) ?? build(setting);
  built.set(setting, decor);
  return decor;
}
