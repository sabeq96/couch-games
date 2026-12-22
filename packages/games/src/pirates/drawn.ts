import type { Chest, ChestKind } from "./chests.ts";
import type { PirateMatch } from "./match.ts";
import { PIRATES, angleDelta } from "./ship.ts";
import type { Ship } from "./ship.ts";

export interface Drawn {
  x: number;
  y: number;
  heading: number;
  /** m above the water. */
  height: number;
}

/** The most room a chest needs above a deck, m; it is also how they are stacked. */
export const CHEST_HEIGHT: Record<ChestKind, number> = { small: 0.7, medium: 0.95, big: 1.25 };
const DECK = 1.1; // m above the water
const HOP = 4; // m a chest flies up when it scatters, and a ship when the whale throws it

/** Where `chest` is to be drawn now; its holder's deck when it has one, biggest at the bottom. */
export function chestAt(match: PirateMatch, chest: Chest, out: Drawn): void {
  const holder = match.ships.find((s) => s.id === chest.holder);
  if (holder) {
    drawnAt(match, holder, out);
    out.height += DECK;
    for (const below of match.chests.slice(match.chests.indexOf(chest) + 1)) {
      out.height += below.holder === chest.holder ? CHEST_HEIGHT[below.kind] : 0;
    }
    return;
  }
  const k = 1 - chest.landing / PIRATES.land;
  out.x = chest.from.x + (chest.pos.x - chest.from.x) * k;
  out.y = chest.from.y + (chest.pos.y - chest.from.y) * k;
  out.heading = 0;
  out.height = DECK * (1 - k) + HOP * 4 * k * (1 - k);
}

/**
 * Puts into `out` where `ship` is to be drawn now: between its last two steps. The match moves in
 * whole steps, so its real position stands still in some frames and jumps in others.
 */
export function drawnAt(match: PirateMatch, ship: Ship, out: Drawn): void {
  const { before, pos, heading } = ship;
  const k = match.fraction;
  out.x = before.x + (pos.x - before.x) * k;
  out.y = before.y + (pos.y - before.y) * k;
  const air = ship.air > 0 ? (ship.air + (1 - k) * PIRATES.step) / PIRATES.whale.air : 0;
  out.height = Math.max(0, HOP * 4 * air * (1 - air));
  out.heading = heading - angleDelta(before.heading, heading) * (1 - k);
}
