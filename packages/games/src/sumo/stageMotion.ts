import { RINGS } from "./arena.ts";
import { SUMO } from "./sumo.ts";

/** How a breaking ring looks. */
export interface RingLook {
  /** 0 = solid … 1 = about to break. */
  crack: number;
  /** Seconds since it broke off, 0 while it holds. */
  fall: number;
}

/** What the stage needs to know of the match to move the ground. */
export interface GroundNow {
  radius: number;
  cracking: number | null;
  time: number;
}

const CORE = RINGS.length - 1;

/** Moves ring `ring` on by `dt`; `fresh` = a new round has just begun. */
export function stepRing(
  look: RingLook,
  ring: number,
  now: GroundNow,
  fresh: boolean,
  dt: number,
): void {
  const { drops, warning } = SUMO.platform;
  if (now.radius < RINGS[ring]) {
    look.fall += dt;
    look.crack = 1;
    return;
  }
  // A ring that is back is back whole: people already stand on it.
  const cold = fresh || look.fall > 0;
  look.fall = 0;
  look.crack =
    now.cracking === ring
      ? Math.min(1, Math.max(0, 1 - (drops[ring] - now.time) / warning))
      : cold
        ? 0
        : Math.max(0, look.crack - dt * 3);
}

/** Lumps breaking off for every metre the core loses. */
const LUMPS = 53;

/** Lumps not yet broken off, as a fraction, and the radius they were counted at. */
export interface Shedding {
  before: number;
  due: number;
}

/**
 * How many lumps break off the core's rim now that the platform is `radius` wide. Counted by the
 * ground lost, not by time: many frames pass without a step of the match, so without a change.
 */
export function shed(state: Shedding, radius: number): number {
  const lost = Math.min(state.before, RINGS[CORE]) - radius;
  state.before = radius;
  state.due = lost < 0 ? 0 : state.due + lost * LUMPS;
  const lumps = Math.floor(state.due);
  state.due -= lumps;
  return lumps;
}
