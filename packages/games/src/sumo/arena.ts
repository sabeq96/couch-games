import { SUMO } from "./sumo.ts";
import type { Vec2 } from "./sumo.ts";

/** The platform's radius: whole, then once its outer section has fallen. */
export const RINGS = [15, 11] as const;

export interface Drum {
  pos: Vec2;
  radius: number;
  /** 0 = it goes with the outer section, 1 = it stands on what stays. */
  ring: number;
}

export type LayoutId = "cross" | "gate" | "triangle" | "scatter" | "carousel";

export const LAYOUTS: ReadonlyArray<LayoutId> = [
  "cross",
  "gate",
  "triangle",
  "scatter",
  "carousel",
];

const DEGREE = Math.PI / 180;

/** `count` positions evenly round a circle, the first at `angle`. */
function circle(count: number, distance: number, angle: number): Array<Vec2> {
  return Array.from({ length: count }, (_, i) => {
    const a = angle + (i * 2 * Math.PI) / count;
    return { x: Math.cos(a) * distance, y: Math.sin(a) * distance };
  });
}

// Drums keep off the circle the wrestlers start on.
const POSITIONS: Record<LayoutId, (time: number) => Array<Vec2>> = {
  cross: () => [{ x: 0, y: 0 }, ...circle(4, 9.75, 45 * DEGREE)],
  // Two gates, left and right, with an empty middle.
  gate: () => [
    { x: -9.25, y: -2.94 },
    { x: -9.25, y: 2.94 },
    { x: 9.25, y: -2.94 },
    { x: 9.25, y: 2.94 },
  ],
  triangle: () => circle(3, 4, 30 * DEGREE),
  scatter: () => [
    { x: -1.5, y: -3.75 },
    { x: 4.1, y: 2.75 },
    { x: -4, y: 1.9 },
    { x: 8.75, y: -6.8 },
    { x: -5.4, y: 10.2 },
    { x: -10.5, y: -5.1 },
  ],
  carousel: (time) => circle(4, 4.35, time * SUMO.drum.turn),
};

/** The drums of a layout after `time` s of fight; only the carousel moves. */
export function drumsAt(layout: LayoutId, time: number): Array<Drum> {
  const { radius } = SUMO.drum;
  return POSITIONS[layout](time).map((pos) => {
    const reach = Math.hypot(pos.x, pos.y) + radius;
    // The ring under its outer side: no drum ever hangs over the edge.
    return { pos, radius, ring: RINGS.filter((r) => r > reach).length - 1 };
  });
}

/** A random layout, never the last one again. */
export function pickLayout(random: () => number, last: LayoutId | null): LayoutId {
  const others = LAYOUTS.filter((l) => l !== last);
  return others[Math.floor(random() * others.length)];
}

const TRIES = 20;

/** A random spot within `radius` of the centre, `gap` clear of each taken place; null if there seems to be none. */
export function findSpot(
  random: () => number,
  radius: number,
  taken: ReadonlyArray<{ pos: Vec2; gap: number }>,
): Vec2 | null {
  for (let i = 0; i < TRIES && radius > 0; i++) {
    const angle = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * radius; // sqrt: even over the area
    const pos = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
    if (taken.every((t) => Math.hypot(t.pos.x - pos.x, t.pos.y - pos.y) > t.gap)) {
      return pos;
    }
  }
  return null;
}

export interface Pose {
  pos: Vec2;
  heading: number;
}

/** Position `seat` of `count`, evenly round a circle and facing the centre. */
export function startPose(seat: number, count: number, distance = SUMO.startRadius): Pose {
  const [pos] = circle(1, distance, (seat * 2 * Math.PI) / count);
  return { pos, heading: Math.atan2(-pos.y, -pos.x) };
}
