import type { Chest, ChestKind } from "./chests.ts";
import type { PirateMatch } from "./match.ts";
import { behindWave } from "./sea.ts";
import { PIRATES, angleDelta } from "./ship.ts";
import type { Ship, Vec2 } from "./ship.ts";

export interface Drawn {
  x: number;
  y: number;
  heading: number;
  /** m above the water. */
  height: number;
}

/** Chests are drawn this much bigger than their models, to be told apart from the sofa. */
export const CHEST_SCALE: Record<ChestKind, number> = { small: 2.1, medium: 1.8, big: 1.6 };
/** m each takes up in a stack. */
const CHEST_HEIGHT: Record<ChestKind, number> = {
  small: 0.4 * CHEST_SCALE.small,
  medium: 0.6 * CHEST_SCALE.medium,
  big: 0.8 * CHEST_SCALE.big,
};
const TOP = 2.1; // m above the water where a stack begins: over the sails, which would hide it
const HOP = 4; // m a chest flies up when it scatters, and a ship when the whale throws it

/** How high the chests of ship `id` are stacked, m; only those bigger than `above` if given. */
export function stackHeight({ chests }: PirateMatch, id: string, above?: Chest): number {
  const from = above ? chests.indexOf(above) + 1 : 0;
  return chests
    .slice(from)
    .reduce((sum, c) => sum + (c.holder === id ? CHEST_HEIGHT[c.kind] : 0), 0);
}

/** Where `chest` is to be drawn now; on top of its holder when it has one, biggest at the bottom. */
export function chestAt(match: PirateMatch, chest: Chest, out: Drawn): void {
  const holder = match.ships.find((s) => s.id === chest.holder);
  if (holder) {
    drawnAt(match, holder, out);
    out.height += TOP + stackHeight(match, holder.id, chest);
    return;
  }
  const k = 1 - chest.landing / PIRATES.land;
  out.x = chest.from.x + (chest.pos.x - chest.from.x) * k;
  out.y = chest.from.y + (chest.pos.y - chest.from.y) * k;
  out.heading = 0;
  out.height = TOP * (1 - k) + HOP * 4 * k * (1 - k);
}

/** m the top of a wave is above the water. */
export const CREST = 1.1;

/** How high the wave lifts what is at `at`, following its round back. */
function swell({ wave }: PirateMatch, at: Vec2): number {
  if (!wave) {
    return 0;
  }
  const off = (behindWave(wave, at) / PIRATES.wave.width) * 2 - 1;
  return CREST * Math.sqrt(Math.max(0, 1 - off * off));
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
  out.height = Math.max(swell(match, out), HOP * 4 * air * (1 - air));
  out.heading = heading - angleDelta(before.heading, heading) * (1 - k);
}
