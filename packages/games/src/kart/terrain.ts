import { TRACK, TRACK_LENGTH, locate, pointAt } from "./track.ts";

const HALF = TRACK.width / 2;
const FLAT = 6; // m from the road edge kept flat, so no ground triangle rises over the kerb
const HILL_RISE = 10; // m beyond FLAT over which the hills fade in

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Rolling hills before flattening near the road. */
function hills(x: number, y: number): number {
  return (
    0.9 +
    0.9 * Math.sin(x * 0.045 + 1.3) * Math.cos(y * 0.05 - 0.4) +
    0.6 * Math.sin(x * 0.11 + y * 0.07)
  );
}

/** Terrain height at (x, y) when its offset from the centre line is already known. */
export function heightAt(x: number, y: number, lateral: number): number {
  return smoothstep((Math.abs(lateral) - HALF - FLAT) / HILL_RISE) * hills(x, y);
}

/** Terrain height (Three y) at rule point (x, y); 0 on and near the road. */
export function groundHeight(x: number, y: number): number {
  return heightAt(x, y, locate({ x, y }).lateral);
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Axis-aligned bounds of the track centre line. */
export function trackBounds(): Bounds {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let a = 0; a < TRACK_LENGTH; a += 2) {
    const { pos } = pointAt(a);
    b.minX = Math.min(b.minX, pos.x);
    b.maxX = Math.max(b.maxX, pos.x);
    b.minY = Math.min(b.minY, pos.y);
    b.maxY = Math.max(b.maxY, pos.y);
  }
  return b;
}
