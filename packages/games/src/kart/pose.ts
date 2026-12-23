import type { Kart } from "./kart.ts";
import { BLAST, JUMP } from "./kart.ts";
import { boardHeight } from "./terrain.ts";
import { KICKERS, SHORTCUT } from "./track.ts";

/** How a kart sits above its rule position: drawn only, the rules stay on the 2D plane. */
export interface KartPose {
  /** m above the road (negative: down in a pit). */
  lift: number;
  /** rad, nose up > 0. */
  pitch: number;
  /** m forward of the rule position. */
  ahead: number;
}

/** Ramp before each lip (m): curves up from the road to `height` at the lip. */
export const RAMP = { length: 16, height: 2 };

/** Flight apex per (s of flight × m/s at launch), its cap (m); fall depth below the water, nose (rad). */
const ARC = { height: 0.12, max: 8 };
const FALL = { depth: 2, drift: 2, nose: 0.9 };
const FLAT: KartPose = { lift: 0, pitch: 0, ahead: 0 };

const ramp = (at: number, lip: number): number =>
  at > lip - RAMP.length && at <= lip
    ? RAMP.height * ((at - lip + RAMP.length) / RAMP.length) ** 2
    : 0;

/** Height (m) of a ramp above the road at `along`, or above the board `cut` m along it. */
export function rampHeight(along: number, cut: number | null): number {
  return cut === null
    ? KICKERS.reduce((high, lip) => high + ramp(along, lip), 0)
    : ramp(cut, SHORTCUT.jump.lip);
}

/** How far through a bomb's throw the kart is, 0…1 (0 when not thrown). */
export function hopProgress(k: Kart): number {
  return k.hop > 0 ? 1 - k.hop / BLAST.hopTime : 0;
}

/** Pose of kart `k`: on a ramp, in flight or falling off the board. */
export function kartPose(k: Kart): KartPose {
  if (k.fall > 0) {
    const q = 1 - k.fall / JUMP.fallTime;
    const down = (k.cut === null ? 0 : boardHeight(k.cut)) + FALL.depth;
    return { lift: -down * q * q, pitch: -FALL.nose * q, ahead: FALL.drift * q };
  }
  if (k.air > 0) {
    // Parabola over the flight from the lip down to the road beyond.
    // Speed is frozen in the air, so it is the speed of the whole flight.
    const speed = Math.abs(k.speed);
    const p = 1 - k.air / k.flight;
    const h = Math.min(ARC.max, ARC.height * k.flight * speed);
    const run = Math.max(1, speed * k.flight); // m flown
    return {
      lift: RAMP.height * (1 - p) + 4 * h * p * (1 - p),
      pitch: Math.atan((4 * h * (1 - 2 * p) - RAMP.height) / run),
      ahead: 0,
    };
  }
  const p = hopProgress(k);
  const hop = 4 * BLAST.hopHeight * p * (1 - p);
  const on = rampHeight(k.along, k.cut);
  if (on > 0) {
    // Slope of the ramp's parabola at this height.
    const slope = (2 * Math.sqrt(on * RAMP.height)) / RAMP.length;
    return { lift: hop + on, pitch: Math.atan(slope), ahead: 0 };
  }
  return hop > 0 ? { ...FLAT, lift: hop } : FLAT;
}
