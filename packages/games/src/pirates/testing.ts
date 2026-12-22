import { PirateMatch } from "./match.ts";
import type { PirateEvent } from "./match.ts";
import type { LayoutId } from "./sea.ts";
import { PIRATES } from "./ship.ts";
import type { Ship } from "./ship.ts";

/** What the tests of this folder share. */

export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A match that has just started, with nothing yet in `takeEvents`. */
export function started(
  ids: Array<string>,
  layout: LayoutId = "tropic",
  random: () => number = seeded(1),
): PirateMatch {
  const match = new PirateMatch(ids, layout, random);
  match.update(PIRATES.countdown);
  match.takeEvents();
  return match;
}

export const get = (match: PirateMatch, id: string): Ship => match.ships.find((s) => s.id === id)!;

/** Puts a ship somewhere, standing still. */
export function place(match: PirateMatch, id: string, x: number, y: number, heading = 0): Ship {
  return Object.assign(get(match, id), { pos: { x, y }, vel: { x: 0, y: 0 }, heading });
}

/** Steps for `seconds` or until `done`, collecting events. */
export function run(
  match: PirateMatch,
  seconds: number,
  done: () => boolean = () => false,
): Array<PirateEvent> {
  const events: Array<PirateEvent> = [];
  for (let i = 0; i < Math.round(seconds / PIRATES.step) && !done(); i++) {
    match.update(PIRATES.step);
    events.push(...match.takeEvents());
  }
  return events;
}

export const ofType = <T extends PirateEvent["type"]>(events: Array<PirateEvent>, type: T) =>
  events.filter((e): e is Extract<PirateEvent, { type: T }> => e.type === type);
