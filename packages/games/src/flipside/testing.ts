import type { Tile } from "./board.ts";
import { FLIPSIDE } from "./config.ts";
import { distance } from "./hex.ts";
import { FlipsideMatch } from "./match.ts";
import type { FlipsideEvent, King } from "./match.ts";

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

export const IDS = ["a", "b", "c", "d"];

/** A started match with nothing yet in `takeEvents`. */
export function started(ids: ReadonlyArray<string> = IDS, seed = 1): FlipsideMatch {
  const match = new FlipsideMatch(ids, seeded(seed));
  match.update(FLIPSIDE.countdown);
  match.takeEvents();
  return match;
}

/** A started match on open grass, with only the castles, the bank and the middle, and no units. */
export function field(ids: ReadonlyArray<string> = IDS): FlipsideMatch {
  const match = started(ids);
  for (const t of match.board.tiles) {
    const keep = t.place === "castle" || t.place === "hoard" || t.place === "bank";
    Object.assign(t, { ground: "grass", bridge: false, faceUp: true, age: FLIPSIDE.flip });
    t.place = keep ? t.place : null;
  }
  match.board.version++;
  match.units = [];
  match.wanderers = [];
  match.kings.forEach((k) => (k.alone = -1e9)); // no free spearmen
  return match;
}

/** An empty hex of a field, `far` hexes from every castle at least. */
export const empty = (match: FlipsideMatch, far = 2, n = 0): Tile =>
  match.board.tiles.filter(
    (t) =>
      t.place === null &&
      !t.next.includes(null) &&
      match.castles.every((c) => distance(c.tile.hex, t.hex) >= far),
  )[n];

/** Stands a king on a hex. */
export function stand(match: FlipsideMatch, id: string, tile: Tile): King {
  const king = match.king(id)!;
  king.pos = { ...tile.at };
  return king;
}

/** Moves on for `seconds` or until `done`, collecting events. */
export function run(
  match: FlipsideMatch,
  seconds: number,
  done: () => boolean = () => false,
): Array<FlipsideEvent> {
  const events: Array<FlipsideEvent> = [];
  for (let i = 0; i < Math.round(seconds / FLIPSIDE.step) && !done(); i++) {
    match.update(FLIPSIDE.step);
    events.push(...match.takeEvents());
  }
  return events;
}

export function press(match: FlipsideMatch, id: string, button: "a" | "b" | "x"): void {
  match.input(id, { button, down: true });
  match.input(id, { button, down: false });
}

export function send(match: FlipsideMatch, id: string, x: number, y: number): void {
  match.input(id, { button: "a", down: true });
  match.input(id, { aim: { x, y } });
  match.input(id, { button: "a", down: false });
}
