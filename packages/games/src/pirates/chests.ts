import { SEA } from "./sea.ts";
import type { Island } from "./sea.ts";
import type { Vec2 } from "./ship.ts";

export const CHEST_KINDS = ["small", "medium", "big"] as const;
export type ChestKind = (typeof CHEST_KINDS)[number];

/** `points` a second for the holder's bar, and the share of speed it costs. */
export const CHESTS: Record<ChestKind, { points: number; slow: number }> = {
  small: { points: 1, slow: 0.05 },
  medium: { points: 2, slow: 0.1 },
  big: { points: 3, slow: 0.15 },
};

export interface Chest {
  kind: ChestKind;
  /** The ship that has it; null = floating at `pos`. */
  holder: string | null;
  pos: Vec2;
  /** Where it hopped off, for as long as it is landing. */
  from: Vec2;
  /** Seconds until it can be taken. */
  landing: number;
}

// m. `apart` = more than one ship can sweep up at once.
const SCATTER = { near: 7, far: 14, edge: 3, island: 2, apart: 8 };
const TRIES = { directions: 24, each: 3 };

/** `count` places around `from` where a ship can reach a chest, clear of the `taken` ones. */
export function scatter(
  from: Vec2,
  count: number,
  islands: ReadonlyArray<Island>,
  taken: ReadonlyArray<Vec2>,
  random: () => number,
): Array<Vec2> {
  // Tried all the way round, so that some are in open water even from a corner.
  const open = Array.from({ length: TRIES.directions * TRIES.each }, (_, i): Vec2 => {
    const angle = ((i + random()) / TRIES.directions) * 2 * Math.PI;
    const far = SCATTER.near + (SCATTER.far - SCATTER.near) * random();
    return { x: from.x + Math.cos(angle) * far, y: from.y + Math.sin(angle) * far };
  }).filter(
    (p) =>
      Math.abs(p.x) <= SEA.width / 2 - SCATTER.edge &&
      Math.abs(p.y) <= SEA.height / 2 - SCATTER.edge &&
      islands.every((i) => Math.hypot(p.x - i.pos.x, p.y - i.pos.y) >= i.radius + SCATTER.island),
  );
  const spots: Array<Vec2> = [];
  while (spots.length < count) {
    const others = [...taken, ...spots];
    const room = (p: Vec2) => Math.min(...others.map((o) => Math.hypot(p.x - o.x, p.y - o.y)));
    const free = open.filter((p) => room(p) >= SCATTER.apart);
    spots.push(
      free.length > 0
        ? free[Math.floor(random() * free.length)]
        : open.reduce((best, p) => (room(p) > room(best) ? p : best)),
    );
  }
  return spots;
}
