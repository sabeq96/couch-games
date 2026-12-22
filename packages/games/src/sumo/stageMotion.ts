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

/** Moves the falling section on by `dt`. */
export function stepRing(look: RingLook, ring: number, now: GroundNow, dt: number): void {
  const { dropAt, warning } = SUMO.platform;
  if (now.radius < RINGS[ring]) {
    look.fall += dt;
    look.crack = 1;
    return;
  }
  look.fall = 0;
  look.crack =
    now.cracking === ring
      ? Math.min(1, Math.max(0, 1 - (dropAt - now.time) / warning))
      : Math.max(0, look.crack - dt * 3);
}
