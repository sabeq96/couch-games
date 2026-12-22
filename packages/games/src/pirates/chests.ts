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

/** m from where chests come to where they may land, and between them. */
interface Area {
  near: number;
  far: number;
  apart: number;
}
/** A match starts with them round the middle; those of a sunk ship land anywhere but near it. */
export const START_AREA: Area = { near: 7, far: 14, apart: 8 };
export const SUNK_AREA: Area = { near: 12, far: Infinity, apart: 14 };

const CLEAR = { edge: 3, island: 2 }; // m
const TRIES = 400;

/** `count` random places in `area` where a ship can reach a chest, clear of the `taken` ones. */
export function scatter(
  from: Vec2,
  area: Area,
  count: number,
  islands: ReadonlyArray<Island>,
  taken: ReadonlyArray<Vec2>,
  random: () => number,
): Array<Vec2> {
  const place = (size: number) => (random() - 0.5) * (size - 2 * CLEAR.edge);
  const open = Array.from({ length: TRIES }, (): Vec2 => ({
    x: place(SEA.width),
    y: place(SEA.height),
  })).filter((p) => {
    const far = Math.hypot(p.x - from.x, p.y - from.y);
    return (
      far >= area.near &&
      far <= area.far &&
      islands.every((i) => Math.hypot(p.x - i.pos.x, p.y - i.pos.y) >= i.radius + CLEAR.island)
    );
  });
  const spots: Array<Vec2> = [];
  while (spots.length < count) {
    const others = [...taken, ...spots];
    const room = (p: Vec2) => Math.min(...others.map((o) => Math.hypot(p.x - o.x, p.y - o.y)));
    const free = open.filter((p) => room(p) >= area.apart);
    spots.push(
      free.length > 0
        ? free[Math.floor(random() * free.length)]
        : open.reduce((best, p) => (room(p) > room(best) ? p : best)),
    );
  }
  return spots;
}
