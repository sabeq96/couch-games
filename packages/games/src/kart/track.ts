export interface Vec2 {
  x: number;
  y: number;
}

const CONTROL: ReadonlyArray<readonly [number, number]> = [
  // Start/finish straight, heading east.
  [0, -142],
  [18.6, -142],
  [37.1, -142],
  [55.7, -142],
  [74.3, -142],
  [92.9, -142],
  [111.4, -142],
  // Fast sweeper (R 140).
  [130, -142],
  [142.2, -141.5],
  [154.3, -139.9],
  [166.2, -137.2],
  [177.9, -133.6],
  [189.2, -128.9],
  [200, -123.2],
  [210.3, -116.7],
  [220, -109.2],
  [229, -101],
  [237.2, -92],
  [244.7, -82.3],
  [251.2, -72],
  [256.9, -61.2],
  [261.6, -49.9],
  [265.2, -38.2],
  [267.9, -26.3],
  [269.5, -14.2],
  [270, -2],
  // North straight.
  [270, 15.5],
  [270, 33],
  [270, 50.5],
  [270, 68],
  // Hairpin 1 (R 20).
  [266.2, 79.8],
  [256.2, 87],
  [243.8, 87],
  [233.8, 79.8],
  [230, 68],
  // Down to the chicane.
  [230, 51.3],
  [230, 34.7],
  [230, 18],
  // Left-hander (R 20) into the chicane.
  [227.3, 8],
  [220, 0.7],
  [210, -2],
  // Chicane: left, short straight, right (R 20).
  [200, 0.7],
  [192.7, 8],
  [187.7, 16.7],
  [180.4, 24],
  [170.4, 26.7],
  // Back straight, heading west.
  [150.7, 26.7],
  [131.1, 26.7],
  [111.4, 26.7],
  [91.8, 26.7],
  [72.1, 26.7],
  [52.5, 26.7],
  [32.9, 26.7],
  [13.2, 26.7],
  [-6.4, 26.7],
  [-26.1, 26.7],
  [-45.7, 26.7],
  [-65.4, 26.7],
  [-85, 26.7],
  [-104.6, 26.7],
  // Hairpin 2 (R 20).
  [-116.4, 22.8],
  [-123.7, 12.8],
  [-123.7, 0.5],
  [-116.4, -9.5],
  [-104.6, -13.3],
  // Short straight, then left (R 25) down the west side.
  [-85.2, -13.3],
  [-65.7, -13.3],
  [-53.2, -16.7],
  [-44.1, -25.8],
  [-40.7, -38.3],
  [-40.7, -58],
  [-40.7, -77.7],
  [-40.7, -97.3],
  [-40.7, -117],
  // Right (R 25) onto the start straight.
  [-37.4, -129.5],
  [-28.2, -138.7],
  [-15.7, -142],
];

/** Control points of the closed centre line; start/finish is at the first, travel toward the second. */
export const TRACK = {
  width: 14 as const,
  points: CONTROL.map(([x, y]) => ({ x, y })) as ReadonlyArray<Vec2>,
};

export const CHECKPOINTS = 8;

/** A position with a travel heading: forward is (cos heading, sin heading). */
export interface Pose {
  pos: Vec2;
  heading: number;
}

/** Where a point sits relative to the centre line. */
export interface TrackPosition {
  along: number;
  lateral: number;
}

// Uniform Catmull-Rom point between p1 and p2 at t in [0, 1].
function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}

// Centre line as a closed polyline sampled about every metre; LINE[0] is the start/finish.
const LINE: Array<Vec2> = [];
{
  const pts = TRACK.points;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y)));
    for (let s = 0; s < steps; s++) {
      LINE.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
}

// ALONG[i] = arc length from LINE[0] to LINE[i]; ALONG[LINE.length] closes the loop.
const ALONG: Array<number> = [0];
for (let i = 0; i < LINE.length; i++) {
  const a = LINE[i];
  const b = LINE[(i + 1) % LINE.length];
  ALONG.push(ALONG[i] + Math.hypot(b.x - a.x, b.y - a.y));
}

export const TRACK_LENGTH: number = ALONG[LINE.length];

/** Length of one checkpoint segment. */
export const SEGMENT = TRACK_LENGTH / CHECKPOINTS;

/** Axis-aligned bounds of the centre line. */
export const TRACK_BOUNDS = {
  minX: Math.min(...LINE.map((p) => p.x)),
  maxX: Math.max(...LINE.map((p) => p.x)),
  minY: Math.min(...LINE.map((p) => p.y)),
  maxY: Math.max(...LINE.map((p) => p.y)),
};

const wrap = (along: number) => ((along % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;

/** Signed shortest difference b − a along the closed track, in (−L/2, L/2]. */
export function alongDelta(a: number, b: number): number {
  const d = wrap(b - a);
  return d > TRACK_LENGTH / 2 ? d - TRACK_LENGTH : d;
}

/** Angle difference b − a wrapped into (−π, π]. */
export function angleDelta(a: number, b: number): number {
  const d = (((b - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d;
}

/** Centre-line position and travel heading at arc length `along` (wraps). */
export function pointAt(along: number): Pose {
  const a = wrap(along);
  let lo = 0;
  let hi = LINE.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ALONG[mid] <= a) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const p = LINE[lo];
  const q = LINE[(lo + 1) % LINE.length];
  const t = (a - ALONG[lo]) / (ALONG[lo + 1] - ALONG[lo]);
  return {
    pos: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t },
    heading: Math.atan2(q.y - p.y, q.x - p.x),
  };
}

/** Nearest centre-line arc length and signed offset from it (+ = right of travel). */
export function locate(p: Vec2): TrackPosition {
  let best = Infinity;
  let along = 0;
  let lateral = 0;
  for (let i = 0; i < LINE.length; i++) {
    const a = LINE[i];
    const b = LINE[(i + 1) % LINE.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const cx = a.x + dx * t;
    const cy = a.y + dy * t;
    const d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2;
    if (d2 < best) {
      best = d2;
      along = ALONG[i] + (ALONG[i + 1] - ALONG[i]) * t;
      // Right of travel is heading + π/2, i.e. (-dy, dx).
      lateral = ((p.x - cx) * -dy + (p.y - cy) * dx) / Math.sqrt(len2);
    }
  }
  return { along: wrap(along), lateral };
}

export function checkpointOf(along: number): number {
  return Math.floor(along / SEGMENT);
}

/** The point `lateral` metres right of the centre line at `along`, with the travel heading there. */
export function offset(along: number, lateral: number): Pose {
  const { pos, heading } = pointAt(along);
  const r = heading + Math.PI / 2;
  return { pos: { x: pos.x + Math.cos(r) * lateral, y: pos.y + Math.sin(r) * lateral }, heading };
}

/** Starting positions: 2 abreast, rows 4 m apart, first row 4 m behind the line, facing it. */
export function gridSlots(count: number): Array<Pose> {
  const heading = pointAt(0).heading;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 2);
    const { pos } = offset(-4 - row * 4, i % 2 === 0 ? -3.5 : 3.5);
    return { pos, heading };
  });
}

/** Mystery box positions: rows at 20 %, 50 %, 80 % of the lap, 4 boxes evenly across the road. */
export const BOX_ROWS: ReadonlyArray<Vec2> = [0.2, 0.5, 0.8].flatMap((f) =>
  [1, 2, 3, 4].map((k) => offset(f * TRACK_LENGTH, TRACK.width * (k / 5 - 0.5)).pos),
);

/** Lateral distance of the barrier on each side of the centre line. */
export const FENCE = { offset: TRACK.width / 2 + 3 };

/** A jump: ramp lip at `along`, then a hole across the road for `gap` metres. */
export interface Jump {
  along: number;
  gap: number;
}

/** One jump near the end of the start straight, one in the middle of the back straight. */
export const JUMPS: ReadonlyArray<Jump> = [
  { along: 70, gap: 10 },
  { along: 750, gap: 10 },
];

/** The jump whose hole covers `along`, if any. */
export function inGap(along: number): Jump | null {
  return JUMPS.find((j) => along >= j.along && along < j.along + j.gap) ?? null;
}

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
  | "windmill";

export const TREE_KINDS: ReadonlyArray<DecorKind> = ["pine", "round", "poplar", "birch", "bushy"];

/** A purely decorative object; `heading` is the way it faces, `tint` (0…1) varies its colour. */
export interface Decor {
  kind: DecorKind;
  pos: Vec2;
  heading: number;
  scale: number;
  tint: number;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Heading change over the 10 m around `along`: > 0 turns right, so the outside is to the left. */
export function turnAt(along: number): number {
  return angleDelta(pointAt(along - 5).heading, pointAt(along + 5).heading);
}

// Hand-placed set pieces at (along, lateral) spots; farm offsets are in along/lateral metres.
const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [420, 485],
  [565, 585],
  [595, 615],
  [890, 955],
];
const FARMS: ReadonlyArray<readonly [number, number]> = [
  [150, -45],
  [320, -40],
  [770, -45],
  [1070, -40],
];
const FARM: ReadonlyArray<readonly [DecorKind, number, number]> = [
  ["house", 0, 0],
  ["barn", 16, 4],
  ["haystack", -11, -2],
  ["haystack", -9, 6],
  ["haystack", 6, 12],
];

function setPieces(random: () => number): Array<Decor> {
  const out: Array<Decor> = [];
  // `heading` relative to the track: 0 = along travel, π/2 = facing right of travel.
  const put = (kind: DecorKind, along: number, lateral: number, heading: number, scale = 1) => {
    const pose = offset(along, lateral);
    out.push({ kind, pos: pose.pos, heading: pose.heading + heading, scale, tint: random() });
  };
  const start = -(FENCE.offset + 9);
  put("gantry", 0, 0, 0);
  put("grandstand", 0, start, Math.PI / 2);
  put("windmill", 700, -50, Math.PI / 2, 1.5);
  for (const [from, to] of CORNERS) {
    for (let a = from; a <= to; a += 5) {
      put("tyres", a, -Math.sign(turnAt(a)) * (FENCE.offset + 3), random() * Math.PI);
    }
  }
  for (const [along, lateral] of FARMS) {
    const side = Math.sign(lateral);
    for (const [kind, da, dl] of FARM) {
      put(kind, along + da, lateral + side * dl, (side * -Math.PI) / 2, 0.85 + random() * 0.3);
    }
  }
  return out;
}

/** Trees, bushes, flowers and rocks scattered by a fixed seed, plus set pieces; none of it is solid. */
export const DECOR: ReadonlyArray<Decor> = (() => {
  const random = mulberry32(7);
  const pieces = setPieces(random);
  const buildings = pieces.filter((d) => d.kind !== "tyres" && d.kind !== "gantry");
  const margin = 60;
  const b = TRACK_BOUNDS;
  const minX = b.minX - margin;
  const minY = b.minY - margin;
  const spanX = b.maxX + margin - minX;
  const spanY = b.maxY + margin - minY;
  const out: Array<Decor> = [];
  /** `clearance`: least distance (m) from the centre line. */
  const scatter = (
    kinds: ReadonlyArray<DecorKind>,
    count: number,
    minScale: number,
    maxScale: number,
    clearance = FENCE.offset + 3,
  ) => {
    let placed = 0;
    while (placed < count) {
      const pos = { x: minX + random() * spanX, y: minY + random() * spanY };
      if (
        Math.abs(locate(pos).lateral) < clearance ||
        buildings.some((b) => Math.hypot(b.pos.x - pos.x, b.pos.y - pos.y) < 14)
      ) {
        continue;
      }
      out.push({
        kind: kinds[Math.floor(random() * kinds.length)],
        pos,
        heading: random() * 2 * Math.PI,
        scale: minScale + random() * (maxScale - minScale),
        tint: random(),
      });
      placed++;
    }
  };
  // Trees stand further out, beyond the reach of a chase camera behind a kart at the fence.
  scatter(TREE_KINDS, 480, 0.7, 1.4, FENCE.offset + 6);
  scatter(["bush"], 120, 0.6, 1.3);
  scatter(["flowers"], 60, 0.8, 1.6);
  scatter(["rock"], 40, 1.2, 2.1);
  return [...pieces, ...out];
})();
