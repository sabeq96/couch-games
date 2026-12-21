import { TRACK, TRACK_LENGTH, locate, pointAt } from "./track.ts";

const HALF = TRACK.width / 2;
const FLAT = 6; // m from the road edge kept level with the road, so no ground rises over the kerb
const HILL_RISE = 10; // m beyond FLAT over which the rolling ground fades in

/** Road hills (drawn only): from and to along the lap, clear of the start, the jumps and landings. */
export const HILLS: ReadonlyArray<{ from: number; to: number; height: number }> = [
  { from: 140, to: 290, height: 6 },
  { from: 390, to: 530, height: 4.5 },
  { from: 625, to: 730, height: 4.5 },
  { from: 955, to: 1075, height: 5 },
];

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Height (m) of the road at `along`, the same across its whole width. */
export function roadHeight(along: number): number {
  const a = ((along % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const hill = HILLS.find((h) => a > h.from && a < h.to);
  return hill
    ? (hill.height / 2) * (1 - Math.cos((2 * Math.PI * (a - hill.from)) / (hill.to - hill.from)))
    : 0;
}

/** Rise per metre of travel at `along`. */
export function roadSlope(along: number): number {
  return roadHeight(along + 0.5) - roadHeight(along - 0.5);
}

const SAMPLES = Array.from({ length: Math.floor(TRACK_LENGTH / 8) }, (_, i) => ({
  ...pointAt(i * 8).pos,
  height: roadHeight(i * 8),
}));

/** Average road height weighted toward the nearest stretches, so there is no step between them. */
function nearbyRoads(x: number, y: number): number {
  let sum = 0;
  let total = 0;
  for (const s of SAMPLES) {
    const w = 1 / ((x - s.x) ** 2 + (y - s.y) ** 2 + 1) ** 2;
    sum += w * s.height;
    total += w;
  }
  return sum / total;
}

/** Rolling ground before levelling near the road. */
function rolling(x: number, y: number): number {
  return (
    0.9 +
    0.9 * Math.sin(x * 0.045 + 1.3) * Math.cos(y * 0.05 - 0.4) +
    0.6 * Math.sin(x * 0.11 + y * 0.07)
  );
}

/** Terrain height at (x, y) when its track position is already known. */
export function heightAt(x: number, y: number, along: number, lateral: number): number {
  const road = roadHeight(along);
  const away = Math.abs(lateral) - HALF - FLAT;
  if (away <= 0) {
    return road;
  }
  const near = road + (nearbyRoads(x, y) - road) * smoothstep(away / 6);
  return near + smoothstep(away / HILL_RISE) * rolling(x, y);
}

/** Terrain height (Three y) at rule point (x, y); the road's own height on and near it. */
export function groundHeight(x: number, y: number): number {
  const { along, lateral } = locate({ x, y });
  return heightAt(x, y, along, lateral);
}
