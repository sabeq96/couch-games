export interface Vec2 {
  x: number;
  y: number;
}

const CONTROL: ReadonlyArray<readonly [number, number]> = [
  // A snake of bends. Start on the long run home at the bottom, heading east; one U-turn dips
  // below that straight and crosses over it on the way down and on the way back.
  [-150, 112],
  [-60, 112],
  [20, 112],
  [100, 112],
  [210, 108],
  [245, 70],
  [220, 35],
  [150, 30],
  [90, 25],
  [75, -5],
  [105, -30],
  [190, -35],
  [231, -70],
  [228, -100],
  [206, -112],
  [184.5, -112.6],
  [172.9, -123.3],
  [170, -150],
  [152, -182],
  [122, -192],
  [92, -182],
  [76, -150],
  [72.5, -124.1],
  [58, -113],
  [32, -112],
  [10, -102],
  [5, -76],
  [15, -25],
  [8, 40],
  [5, 112],
  [2, 160],
  [-35, 188],
  [-75, 165],
  [-82, 112],
  [-80, 40],
  [-75, -55],
  [-90, -100],
  [-130, -110],
  [-165, -85],
  [-160, -30],
  [-176.2, 8.2],
  [-215, 15],
  [-245, 45],
  [-240, 95],
  [-200, 112],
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

/** A polyline and the arc length up to each of its points. */
interface Line {
  points: ReadonlyArray<Vec2>;
  along: ReadonlyArray<number>;
}

/** Samples the curve through `p1` and `p2` about every metre, leaving `p2` to the next piece. */
function sample(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2): Array<Vec2> {
  const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y)));
  return Array.from({ length: steps }, (_, s) => catmullRom(p0, p1, p2, p3, s / steps));
}

/** `points` with their arc lengths; `closed` adds the way back to the first point. */
function measured(points: ReadonlyArray<Vec2>, closed: boolean): Line {
  const along = [0];
  const segments = closed ? points.length : points.length - 1;
  for (let i = 0; i < segments; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    along.push(along[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { points, along };
}

// Centre line as a closed polyline; LINE.points[0] is the start/finish.
const LINE: Line = measured(
  TRACK.points.flatMap((p1, i, pts) => {
    const at = (k: number) => pts[(i + k + pts.length) % pts.length];
    return sample(at(-1), p1, at(1), at(2));
  }),
  true,
);

export const TRACK_LENGTH: number = LINE.along[LINE.points.length];

/** Length of one checkpoint segment. */
export const SEGMENT = TRACK_LENGTH / CHECKPOINTS;

/** Axis-aligned bounds of the centre line. */
export const TRACK_BOUNDS = {
  minX: Math.min(...LINE.points.map((p) => p.x)),
  maxX: Math.max(...LINE.points.map((p) => p.x)),
  minY: Math.min(...LINE.points.map((p) => p.y)),
  maxY: Math.max(...LINE.points.map((p) => p.y)),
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

/** The segment of `line` that arc length `along` is on. */
function segmentAt(line: Line, along: number): number {
  let lo = 0;
  let hi = line.along.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (line.along[mid] <= along) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo;
}

function poseOn(line: Line, along: number): Pose {
  const i = segmentAt(line, along);
  const p = line.points[i];
  const q = line.points[(i + 1) % line.points.length];
  const t = (along - line.along[i]) / (line.along[i + 1] - line.along[i]);
  return {
    pos: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t },
    heading: Math.atan2(q.y - p.y, q.x - p.x),
  };
}

/** The nearest point to `p` on the segments of `line` that `take` lets through. */
function nearest(line: Line, p: Vec2, take: (along: number) => boolean): TrackPosition {
  let best = Infinity;
  let along = 0;
  let lateral = 0;
  for (let i = 0; i < line.along.length - 1; i++) {
    if (!take(line.along[i])) {
      continue;
    }
    const a = line.points[i];
    const b = line.points[(i + 1) % line.points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const cx = a.x + dx * t;
    const cy = a.y + dy * t;
    const d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2;
    if (d2 < best) {
      best = d2;
      along = line.along[i] + (line.along[i + 1] - line.along[i]) * t;
      // Right of travel is heading + π/2, i.e. (-dy, dx).
      lateral = ((p.x - cx) * -dy + (p.y - cy) * dx) / Math.sqrt(len2);
    }
  }
  return { along, lateral };
}

/** Centre-line position and travel heading at arc length `along` (wraps). */
export function pointAt(along: number): Pose {
  return poseOn(LINE, wrap(along));
}

/** How far along the lap from a hint `locate` looks: less than to the other road at the crossing. */
const HINT_REACH = 60;

/**
 * Nearest centre-line arc length and signed offset from it (+ = right of travel). `hint`: where it
 * was last, so that where the road crosses itself it stays on its own road.
 */
export function locate(p: Vec2, hint?: number): TrackPosition {
  const found = nearest(LINE, p, (a) =>
    hint === undefined ? true : Math.abs(alongDelta(hint, a)) < HINT_REACH,
  );
  return { along: wrap(found.along), lateral: found.lateral };
}

/** Where the U-turn crosses the run home. */
const CROSSINGS: ReadonlyArray<Vec2> = [
  { x: 4, y: 112 },
  { x: -82, y: 112 },
];

/** The crossings as distances along the lap: the road below and the bridge over it. */
export const BRIDGES: ReadonlyArray<{ under: number; over: number }> = CROSSINGS.map((p) => ({
  under: nearest(LINE, p, (a) => a < TRACK_LENGTH / 4).along,
  over: nearest(LINE, p, (a) => a > TRACK_LENGTH / 4).along,
}));

/** How far along the lap either road counts as at a crossing. */
export const BRIDGE_REACH = 30;

const atCrossing = (x: number, place: number) => Math.abs(alongDelta(x, place)) < BRIDGE_REACH;

/** Is one of the two on a bridge and the other on the road under it, so they never meet? */
export function apart(a: number, b: number): boolean {
  return BRIDGES.some(
    ({ under, over }) =>
      (atCrossing(a, over) && atCrossing(b, under)) ||
      (atCrossing(a, under) && atCrossing(b, over)),
  );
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
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 2);
    return offset(-4 - row * 4, i % 2 === 0 ? -3.5 : 3.5);
  });
}

/** Mystery boxes: rows at 20 %, 50 %, 80 % of the lap, 4 boxes evenly across the road. */
export const BOX_ROWS: ReadonlyArray<{ along: number; pos: Vec2 }> = [0.2, 0.5, 0.8].flatMap((f) =>
  [1, 2, 3, 4].map((k) => {
    const along = f * TRACK_LENGTH;
    return { along, pos: offset(along, TRACK.width * (k / 5 - 0.5)).pos };
  }),
);

/** Size of a boost pad (m), and the seconds of boost it gives. */
export const PAD = { length: 6, width: 3, boost: 1 };

/** Boost pads, by their middle: after the start, on the pool road, two down the slide, by the veg. */
export const PADS: ReadonlyArray<TrackPosition> = [
  { along: 340, lateral: -4 },
  { along: 760, lateral: 4 },
  { along: 1610, lateral: -3 },
  { along: 1645, lateral: 3 },
  { along: 2065, lateral: 4 },
];

/** Lateral distance of the barrier on each side of the centre line. */
export const FENCE = { offset: TRACK.width / 2 + 3 };

/** The safe hop out of the sandbox: ramp lips across the whole road, with nothing to fall in. */
export const KICKERS: ReadonlyArray<number> = [657];

/** The one shortcut: a narrow board from `from` to `to`, over the paddling pool, with a jump. */
export const SHORTCUT = {
  from: 872,
  to: 1122,
  /** Half the width of the board (m). */
  half: 3,
  /** Its jump: the ramp lip and the length of the hole after it, in metres along the board. */
  jump: { lip: 68, gap: 30 },
};

/** A point `by` metres straight on from `p`. */
const ahead = (p: Pose, by: number): Vec2 => ({
  x: p.pos.x + Math.cos(p.heading) * by,
  y: p.pos.y + Math.sin(p.heading) * by,
});

const CUT: Line = (() => {
  const from = pointAt(SHORTCUT.from);
  const to = pointAt(SHORTCUT.to);
  const before = pointAt(SHORTCUT.from - 15).pos;
  const after = pointAt(SHORTCUT.to + 15).pos;
  // Leaves and rejoins along the road: it first heads for a point 30 m straight on from each end.
  const pts = [before, from.pos, ahead(from, 30), ahead(to, -30), to.pos, after];
  const line = [1, 2, 3].flatMap((i) => sample(pts[i - 1], pts[i], pts[i + 1], pts[i + 2]));
  return measured([...line, to.pos], false);
})();

export const CUT_LENGTH = CUT.along.at(-1) ?? 0;

/** Position and heading `d` metres along the board. */
export function cutPointAt(d: number): Pose {
  return poseOn(CUT, Math.max(0, Math.min(CUT_LENGTH, d)));
}

/** Nearest point of the board: metres along it, and the signed offset from its middle. */
export function cutLocate(p: Vec2): TrackPosition {
  return nearest(CUT, p, () => true);
}

/** The lap distance a kart `d` metres along the board counts as. */
export function cutAlong(d: number): number {
  return SHORTCUT.from + (d / CUT_LENGTH) * (SHORTCUT.to - SHORTCUT.from);
}

/** Where the cat jumps across the road; it first sits on the inside (lateral sign `side`). */
export const POUNCE = { along: 1895, length: 11, side: -1 };

/** Heading change over the 10 m around `along`: > 0 turns right, so the outside is to the left. */
export function turnAt(along: number): number {
  return angleDelta(pointAt(along - 5).heading, pointAt(along + 5).heading);
}
