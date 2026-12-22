import type { PirateMatch } from "./match.ts";
import { angleDelta } from "./ship.ts";
import type { Ship } from "./ship.ts";

/**
 * Puts into `out` where `ship` is to be drawn now: between its last two steps. The match moves in
 * whole steps, so its real position stands still in some frames and jumps in others.
 */
export function drawnAt(
  match: PirateMatch,
  ship: Ship,
  out: { x: number; y: number; heading: number },
): void {
  const { before, pos, heading } = ship;
  const k = match.fraction;
  out.x = before.x + (pos.x - before.x) * k;
  out.y = before.y + (pos.y - before.y) * k;
  out.heading = heading - angleDelta(before.heading, heading) * (1 - k);
}
