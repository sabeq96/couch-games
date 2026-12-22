import { PIRATES } from "./ship.ts";
import type { Ship, Vec2 } from "./ship.ts";

/** m; the middle is (0, 0). */
export const SEA = { width: 56, height: 30 };

export interface Island {
  pos: Vec2;
  radius: number;
}

export const LAYOUT_IDS = ["bath", "tropic", "arctic"] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

/** A lane that carries ships along `points`. */
export interface Current {
  points: ReadonlyArray<Vec2>;
  width: number;
}

export interface Layout {
  islands: ReadonlyArray<Island>;
  current: Current;
}

export const SIDES = ["top", "bottom", "left", "right"] as const;
export type Side = (typeof SIDES)[number];

export interface Wave {
  from: Side;
  /** Seconds until it sets off. */
  warning: number;
  /** How far from its side it is, m. */
  front: number;
}

export interface Whale {
  pos: Vec2;
  /** Seconds until it comes up. */
  warning: number;
}

const island = (x: number, y: number, radius: number): Island => ({ pos: { x, y }, radius });
const lane = (...points: Array<[number, number]>): Current => ({
  points: points.map(([x, y]) => ({ x, y })),
  width: 4,
});

export const LAYOUTS: Record<LayoutId, Layout> = {
  bath: {
    islands: [
      island(-14, -6.5, 3),
      island(13, -7, 2.5),
      island(-10, 7.5, 2.5),
      island(15, 5.5, 3.2),
      island(-21, 3, 1.6),
      island(3, 8.5, 1.8),
    ],
    current: lane([-6, -15], [-4, -9], [2, -5.5], [9, -1.5], [18, -0.5], [28, -0.5]),
  },
  tropic: {
    islands: [
      island(-9, -8, 2.4),
      island(9, 8, 2.4),
      island(-17, 4, 3.2),
      island(17, -4, 3.2),
      island(4.5, -8.6, 1.6),
      island(-4.5, 8.6, 1.6),
    ],
    current: lane([-28, -5], [-18, -4], [-10, -1.5], [-2, 3.5], [9, 2.5], [18, 4], [28, 5]),
  },
  arctic: {
    islands: [
      island(0, -8.5, 2),
      island(-13, -5, 3.4),
      island(-14, 7, 2.2),
      island(12, 7, 3),
      island(19, -4, 2.4),
    ],
    current: lane([7, -15], [7, -8], [5, 0], [1, 7], [-4, 15]),
  },
};

/** How a current carries what is at `at`, m/s. */
export function currentAt({ current }: Layout, at: Vec2): Vec2 {
  let nearest = current.width / 2;
  let flow = { x: 0, y: 0 };
  current.points.slice(1).forEach((b, i) => {
    const a = current.points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const x = (b.x - a.x) / length;
    const y = (b.y - a.y) / length;
    const along = Math.max(0, Math.min(length, (at.x - a.x) * x + (at.y - a.y) * y));
    const d = Math.hypot(at.x - a.x - x * along, at.y - a.y - y * along);
    if (d < nearest) {
      nearest = d;
      flow = { x: x * PIRATES.current.speed, y: y * PIRATES.current.speed };
    }
  });
  return flow;
}

/** The unit direction in which a wave from `side` runs. */
export const WAVE_WAY: Record<Side, Vec2> = {
  top: { x: 0, y: 1 },
  bottom: { x: 0, y: -1 },
  left: { x: 1, y: 0 },
  right: { x: -1, y: 0 },
};

/** How far a wave from `side` has to run. */
export const crossing = (side: Side): number =>
  side === "left" || side === "right" ? SEA.width : SEA.height;

/** How far behind the front of a wave `at` is, m; negative before it. */
export function behindWave({ from, front }: Wave, at: Vec2): number {
  const way = WAVE_WAY[from];
  return front - (at.x * way.x + at.y * way.y + crossing(from) / 2);
}

/** How a wave carries what is at `at`, m/s. */
export function waveAt(wave: Wave, at: Vec2): Vec2 {
  const way = WAVE_WAY[wave.from];
  const { width, push } = PIRATES.wave;
  const behind = behindWave(wave, at);
  const speed = behind >= 0 && behind <= width ? push : 0;
  return { x: way.x * speed, y: way.y * speed };
}

/** A place `clear` m from every edge and island. */
export function openWater(
  islands: ReadonlyArray<Island>,
  clear: number,
  random: () => number,
): Vec2 {
  let pos: Vec2;
  do {
    pos = {
      x: (random() - 0.5) * (SEA.width - 2 * clear),
      y: (random() - 0.5) * (SEA.height - 2 * clear),
    };
  } while (!isOpen(islands, pos, clear));
  return pos;
}

export const isOpen = (islands: ReadonlyArray<Island>, at: Vec2, clear: number): boolean =>
  Math.abs(at.x) <= SEA.width / 2 - clear &&
  Math.abs(at.y) <= SEA.height / 2 - clear &&
  islands.every((i) => Math.hypot(at.x - i.pos.x, at.y - i.pos.y) >= i.radius + clear);

/**
 * Sends a ship back from a wall like a ball; (nx, ny) = unit normal, away from the wall. Returns
 * whether it bounced: a slow ship only stops there.
 */
export function bounce(ship: Ship, nx: number, ny: number): boolean {
  const { keep, stun, soft } = PIRATES.island;
  const into = -(ship.vel.x * nx + ship.vel.y * ny);
  if (into <= 0) {
    return false;
  }
  if (into < soft) {
    ship.vel.x += into * nx;
    ship.vel.y += into * ny;
    return false;
  }
  ship.vel.x = (ship.vel.x + 2 * into * nx) * keep;
  ship.vel.y = (ship.vel.y + 2 * into * ny) * keep;
  const x = Math.cos(ship.heading);
  const y = Math.sin(ship.heading);
  const facing = -(x * nx + y * ny);
  // Thrown against it backwards, the bow already points away.
  if (facing > 0) {
    ship.heading = Math.atan2(y + 2 * facing * ny, x + 2 * facing * nx);
  }
  ship.stunned = Math.max(ship.stunned, stun);
  return true;
}

/** Puts a ship that is in a wall back outside it. Returns whether it bounced off one. */
export function holdOut(ship: Ship, islands: ReadonlyArray<Island>): boolean {
  const { radius } = PIRATES;
  let bounced = false;
  for (const i of islands) {
    const d = Math.hypot(ship.pos.x - i.pos.x, ship.pos.y - i.pos.y);
    if (d < i.radius + radius) {
      const nx = d > 0 ? (ship.pos.x - i.pos.x) / d : 1;
      const ny = d > 0 ? (ship.pos.y - i.pos.y) / d : 0;
      ship.pos.x = i.pos.x + nx * (i.radius + radius);
      ship.pos.y = i.pos.y + ny * (i.radius + radius);
      bounced = bounce(ship, nx, ny) || bounced;
    }
  }
  const x = SEA.width / 2 - radius;
  const y = SEA.height / 2 - radius;
  if (Math.abs(ship.pos.x) > x) {
    ship.pos.x = Math.sign(ship.pos.x) * x;
    bounced = bounce(ship, -Math.sign(ship.pos.x), 0) || bounced;
  }
  if (Math.abs(ship.pos.y) > y) {
    ship.pos.y = Math.sign(ship.pos.y) * y;
    bounced = bounce(ship, 0, -Math.sign(ship.pos.y)) || bounced;
  }
  return bounced;
}
