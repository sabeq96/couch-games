import { CUT_LENGTH, TRACK_LENGTH } from "./track.ts";

/** Heights of the road, [m along the lap, m up], eased from each to the next. Drawn only. */
const HEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  // Into the sandbox, and out of it again after the hop.
  [250, 0],
  [292, 3],
  [348, 3],
  [392, 0],
  // Up the board to the bridge, and down the slide.
  [750, 0],
  [862, 10],
  [920, 10],
  [1000, 0],
];

/** The shortcut board: how high it lies, and over how many metres it gets there from either end. */
export const BOARD = { height: 2.4, rise: 24 };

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
  return BOARD.height * smoothstep(Math.min(d, CUT_LENGTH - d) / BOARD.rise);
}

/** Height (m) of what a kart drives on: the board if `cut` says so, else the road. */
export function surfaceHeight(along: number, cut: number | null): number {
  return cut === null ? roadHeight(along) : boardHeight(cut);
}
