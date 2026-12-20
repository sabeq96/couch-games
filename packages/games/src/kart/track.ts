export interface Vec2 {
  x: number;
  y: number;
}

const CONTROL: ReadonlyArray<readonly [number, number]> = [
  [0, -60],
  [60, -62],
  [100, -45],
  [110, -10],
  [85, 10],
  [50, 15],
  [35, 40],
  [55, 65],
  [40, 85],
  [0, 80],
  [-40, 85],
  [-80, 70],
  [-105, 35],
  [-100, -10],
  [-75, -45],
  [-40, -60],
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

const wrap = (along: number) => ((along % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;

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

export function onRoad(p: Vec2): boolean {
  return Math.abs(locate(p).lateral) <= TRACK.width / 2;
}

export function checkpointOf(along: number): number {
  return Math.floor(along / (TRACK_LENGTH / CHECKPOINTS));
}

function offset(along: number, lateral: number): Pose {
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

export interface Obstacle {
  kind: "tree" | "rock";
  pos: Vec2;
  radius: number;
  scale: number;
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

/** Trees and rocks around the track, fixed by seed, never within 4 m of the road. */
export const SCENERY: ReadonlyArray<Obstacle> = (() => {
  const random = mulberry32(7);
  const margin = 60;
  const xs = LINE.map((p) => p.x);
  const ys = LINE.map((p) => p.y);
  const minX = Math.min(...xs) - margin;
  const minY = Math.min(...ys) - margin;
  const spanX = Math.max(...xs) + margin - minX;
  const spanY = Math.max(...ys) + margin - minY;
  const out: Array<Obstacle> = [];
  const place = (kind: Obstacle["kind"], count: number, baseRadius: number) => {
    let placed = 0;
    while (placed < count) {
      const pos = { x: minX + random() * spanX, y: minY + random() * spanY };
      if (Math.abs(locate(pos).lateral) < TRACK.width / 2 + 4) {
        continue;
      }
      const scale = 0.8 + random() * 0.6;
      out.push({ kind, pos, radius: baseRadius * scale, scale });
      placed++;
    }
  };
  place("tree", 160, 1);
  place("rock", 30, 1.5);
  return out;
})();
