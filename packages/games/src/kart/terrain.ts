import { CUT_LENGTH, TRACK_LENGTH } from "./track.ts";

/** Heights of the road, [m along the lap, m up], eased from each to the next. Drawn only. */
const HEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  // Into the sandbox, and out of it again after the hop.
  [560, 0],
  [600, 3],
  [660, 3],
  [705, 0],
  // Up the board onto the U-turn, over the run home twice, and down the slide.
  [1205, 0],
  [1345, 10],
  [1580, 10],
  [1705, 0],
];

/**
 * The shortcut board: how high it lies, and the metres from either end it lies `flat` on the ground
 * and then takes to `rise`. Flat for as long as it shares the road, where karts are still drawn on
 * the road: any higher and they would pass under it.
 */
export const BOARD = { height: 2.4, flat: 30, rise: 20 };

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Height (m) of the road at `along`, the same across its whole width. */
export function roadHeight(along: number): number {
  const a = ((along % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const next = HEIGHTS.findIndex(([at]) => at > a);
  // Past the last keyframe the road is on the ground again.
  if (next < 0) {
    return 0;
  }
  const [from, low] = HEIGHTS[next - 1];
  const [to, high] = HEIGHTS[next];
  return low + (high - low) * smoothstep((a - from) / (to - from));
}

/** Slope of the road at `along` (m up per m on). */
export function roadSlope(along: number): number {
  return roadHeight(along + 0.5) - roadHeight(along - 0.5);
}

/** Height (m) of the board `d` metres along it. */
export function boardHeight(d: number): number {
  return BOARD.height * smoothstep((Math.min(d, CUT_LENGTH - d) - BOARD.flat) / BOARD.rise);
}

/** Height (m) of what a kart drives on: the board if `cut` says so, else the road. */
export function surfaceHeight(along: number, cut: number | null): number {
  return cut === null ? roadHeight(along) : boardHeight(cut);
}
