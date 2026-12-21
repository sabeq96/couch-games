import type { Kart } from "./kart.ts";
import { BLAST, JUMP } from "./kart.ts";
import { JUMPS, inGap } from "./track.ts";

/** How a kart sits above its rule position: drawn only, the rules stay on the 2D plane. */
export interface KartPose {
  /** m above the road (negative: down in a pit). */
  lift: number;
  /** rad, nose up > 0. */
  pitch: number;
  /** m forward of the rule position. */
  ahead: number;
}

/** Ramp before each lip (m): curves up from the road to `height` at `jump.along`. */
export const RAMP = { length: 16, height: 3.5 };

/** Depth of each jump hole (m). */
export const PIT_DEPTH = 14;

/** Flight apex per (s of flight × m/s at launch), its cap (m); fall drift (m) and nose-down (rad). */
const ARC = { height: 0.12, max: 8 };
const FALL = { drift: 3, margin: 1.5, nose: 0.7 };
const FLAT: KartPose = { lift: 0, pitch: 0, ahead: 0 };

/** Height (m) of the ramp surface above the road at `along`; 0 away from ramps. */
export function rampHeight(along: number): number {
  const jump = JUMPS.find((j) => along > j.along - RAMP.length && along <= j.along);
  return jump ? RAMP.height * ((along - jump.along + RAMP.length) / RAMP.length) ** 2 : 0;
}

/** Like `rampHeight`, and sloping back down to the road across the hole. */
export function deckHeight(along: number): number {
  const jump = inGap(along);
  return jump ? RAMP.height * (1 - (along - jump.along) / jump.gap) : rampHeight(along);
}

/** How far through a bomb's throw the kart is, 0…1 (0 when not thrown). */
export function hopProgress(k: Kart): number {
  return k.hop > 0 ? 1 - k.hop / BLAST.hopTime : 0;
}

/** Pose of kart `k` at track position `along`: on a ramp, in flight or falling into a hole. */
export function kartPose(k: Kart, along: number): KartPose {
  if (k.fall > 0) {
    const q = 1 - k.fall / JUMP.fallTime;
    const jump = inGap(along);
    const room = jump ? jump.along + jump.gap - FALL.margin - along : 0;
    return {
      lift: -PIT_DEPTH * q * q,
      pitch: -FALL.nose * q,
      ahead: Math.max(0, Math.min(room, FALL.drift * q)),
    };
  }
  if (k.air > 0) {
    // Parabola over the flight from the lip down to the road beyond the hole.
    // Speed is frozen in the air, so the flight lasted `total` s from the launch.
    const speed = Math.abs(k.speed);
    const total = speed * JUMP.airPerSpeed;
    const p = 1 - k.air / total;
    const h = Math.min(ARC.max, ARC.height * total * speed);
    const run = Math.max(1, speed * total); // m flown
    return {
      lift: RAMP.height * (1 - p) + 4 * h * p * (1 - p),
      pitch: Math.atan((4 * h * (1 - 2 * p) - RAMP.height) / run),
      ahead: 0,
    };
  }
  const p = hopProgress(k);
  const hop = 4 * BLAST.hopHeight * p * (1 - p);
  const ramp = rampHeight(along);
  if (ramp > 0) {
    // Slope of the ramp's parabola at this height.
    const slope = (2 * Math.sqrt(ramp * RAMP.height)) / RAMP.length;
    return { lift: hop + ramp, pitch: Math.atan(slope), ahead: 0 };
  }
  return hop > 0 ? { ...FLAT, lift: hop } : FLAT;
}
