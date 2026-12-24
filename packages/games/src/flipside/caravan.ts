import type { Tile } from "./board.ts";
import type { Vec2 } from "./hex.ts";

/** A king's wagon, which fetches gems from the mines and brings them to the bank by itself. */
export interface Caravan {
  owner: string;
  /** Who it drives for: its owner, or whoever robbed it. */
  side: string;
  pos: Vec2;
  before: Vec2;
  heading: number;
  gems: number;
  health: number;
  /** s nobody can hurt it. */
  safe: number;
  /** s until its owner has a new one; 0 = it is there. */
  back: number;
  /** On its way to the bank, whatever else there is to fetch. */
  toBank: boolean;
  /** The next hexes of its way. */
  way: Array<Tile>;
  /** The board it was planned for, and s until it looks again. */
  version: number;
  look: number;
}

export const newCaravan = (owner: string, health: number, at: Vec2): Caravan => ({
  owner,
  side: owner,
  pos: { ...at },
  before: { ...at },
  heading: Math.PI / 2,
  gems: 0,
  health,
  safe: 0,
  back: 0,
  toBank: false,
  way: [],
  version: -1,
  look: 0,
});
