export const config = {
  /** Bots take the free places up to this many. */
  fillTo: 4,
};

export type Kind = "spearman" | "archer" | "cavalry";
export const KINDS: ReadonlyArray<Kind> = ["spearman", "archer", "cavalry"];

/** How many hexes are in each row, from the middle row out, and where the castles are. */
export interface BoardSize {
  rows: ReadonlyArray<number>;
  castle: { column: number; row: number };
  /** Hexes from every castle at which the places that are nobody's home begin. */
  wild: number;
  /** Patches of each ground, and mountains. */
  woods: number;
  hills: number;
  deserts: number;
  mountains: number;
}
export const LARGE: BoardSize = {
  rows: [11, 10, 11, 10, 9],
  castle: { column: 3.5, row: 3 },
  wild: 3,
  woods: 5,
  hills: 5,
  deserts: 2,
  mountains: 8,
};
export const SMALL: BoardSize = {
  rows: [9, 10, 9, 8],
  castle: { column: 3, row: 2 },
  wild: 2,
  woods: 3,
  hills: 3,
  deserts: 2,
  mountains: 4,
};

// Metres, seconds, health points.
export const FLIPSIDE = {
  step: 1 / 30,
  countdown: 3,
  /** Gems at the bank that win. */
  goal: 5,
  king: { speed: 4.6, size: 0.55, /** s of pushing that flip a hex. */ push: 0.22, boat: 7 },
  /** s a hex takes to turn over; nobody walks on it before. */
  flip: 0.5,
  /** Units a king can have, guards included. */
  party: 5,
  unit: {
    size: 0.4,
    health: 14,
    /** s between blows, and what one takes. */
    every: 1,
    blow: 1.8,
    /** Times that, against the kind it beats and the kind that beats it. */
    good: 1.8,
    bad: 0.6,
    /** m to a foe at which a unit goes for it, and hits it. */
    sight: 4.5,
    reach: 1.1,
    /** m from its king, its goal or its post a unit goes for a foe. */
    leash: 6,
    /** m from the king at which sent units come back by themselves. */
    lost: 13,
    /** s after a call back in which units do not stop to fight. */
    recall: 1.6,
  },
  speed: { spearman: 4.8, archer: 4.8, cavalry: 5.6 } satisfies Record<Kind, number>,
  arrow: { range: 4.6 },
  /** What each ground does for its unit, and desert for all. */
  ground: { road: 1.4, hills: 1.8, woods: 0.55, desert: 0.65 },
  /** m a unit can be sent. */
  send: 8,
  /** s a place takes to capture. */
  capture: 3,
  gold: { start: 10, most: 30, /** s for one from a mine. */ every: 3 },
  price: { spearman: 10, archer: 10, cavalry: 10 } satisfies Record<Kind, number>,
  /** s a mine takes for a gem, and in the desert; how many it keeps. */
  gem: { every: 280, desert: 210, keep: 2 },
  caravan: {
    speed: 2.6,
    road: 1.4,
    camp: 1.4,
    health: 14,
    /** Gems it carries at most. */
    load: 3,
    /** s nobody can hurt it after it changed sides, and until its owner has a new one. */
    safe: 3,
    back: 20,
  },
  wanderers: { count: 3, every: 20, speed: 1, reach: 2 },
  /** s until a king with no units gets a spearman. */
  free: 5,
  barracks: { every: 2, calm: 4 },
  elves: { capture: 1.6, wall: 1.4, hurt: 0.6 },
  castle: {
    /** What the outer and the inner wall take. */
    walls: [44, 38],
    /** Its arbalests: what a shot takes, s between shots with the outer and the inner wall up. */
    shot: 7,
    every: [1.05, 0.75],
    range: 7,
    hold: 20,
  },
  dragon: { at: 600, hold: 30 },
  /** s in a tunnel's mouth before it takes the king; m within which units come along. */
  tunnel: { wait: 2, near: 5 },
};
