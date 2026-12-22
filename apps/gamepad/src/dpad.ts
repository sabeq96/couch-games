import type { Direction } from "@couch/games";

/** Share of the pad's half size around its centre that points nowhere. */
const DEAD_ZONE = 0.2;

/** Clockwise from the right, an eighth of a turn each. */
const SECTORS: ReadonlyArray<ReadonlyArray<Direction>> = [
  ["right"],
  ["right", "down"],
  ["down"],
  ["down", "left"],
  ["left"],
  ["left", "up"],
  ["up"],
  ["up", "right"],
];

/** Directions under a thumb at (x, y) from the pad's centre, as shares of its half size; y is down. */
export function directionsAt(x: number, y: number): ReadonlyArray<Direction> {
  if (Math.hypot(x, y) < DEAD_ZONE) {
    return [];
  }
  return SECTORS[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8];
}
