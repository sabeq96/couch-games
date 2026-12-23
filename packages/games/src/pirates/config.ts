import type { Area, ChestKind } from "./chests.ts";

const DEG = Math.PI / 180;

export const config = {
  /** Bots take the free places up to this many. */
  fillTo: 4,
};

// Metres, seconds, radians.
export const PIRATES = {
  step: 1 / 120,
  countdown: 3,
  /** Points that fill the bar. */
  goal: 300,
  /** s a chest hops before it can be taken. */
  land: 1.6,
  radius: 1.2,
  health: 6,
  /** Until a sunk ship is back. */
  return: 2,
  /** Any speed after a bump. */
  maxSpeed: 22,
  /** `grip` = how fast (m/s²) the velocity follows the bow: less slides more. */
  sail: { speed: 8, turn: 3.5, grip: 11 },
  /** `least` = share of the bar a press takes, `full` = s a full bar lasts, `refill` = s to fill it. */
  ram: {
    least: 0.25,
    full: 2,
    refill: 6,
    speed: 18,
    turn: 1.8,
    /** A ram hits what is this close to the bow, either way. */
    bow: 60 * DEG,
    /** Speed at which the rammer goes back. */
    bounce: 7,
  },
  /** `arc` = how wide each side fires. */
  shot: {
    reload: 1.5,
    speed: 14,
    range: 14,
    radius: 0.35,
    damage: 1,
    push: 3,
    stun: 0.1,
    arc: 90 * DEG,
  },
  /** What a ram does, from sailing speed to full ram speed; `damageAt` = m/s for 2 and for 3. */
  hit: { push: [6, 14], stun: [0.25, 0.5], damageAt: [11, 15] },
  /** `keep` = share of the speed left after a bounce; slower than `soft` into it does not bounce. */
  island: { keep: 0.9, stun: 0.2, soft: 3 },
  current: { speed: 4 },
  /** Comes `every` s; `push` = how fast it carries what is on the `width` m behind its front. */
  wave: { every: 30, warning: 3, speed: 14, width: 5, push: 8 },
  /** Comes after a while within `every`; `ahead` = chance that it waits where a ship is going. */
  duck: { every: [12, 20], warning: 2, radius: 3.2, air: 1, ahead: 0.6 },
};

/** `points` a second for the holder's bar, and the share of speed it costs. */
export const CHESTS: Record<ChestKind, { points: number; slow: number }> = {
  small: { points: 1, slow: 0.05 },
  medium: { points: 2, slow: 0.1 },
  big: { points: 3, slow: 0.15 },
};

/** A match starts with them round the middle; those of a sunk ship land anywhere but near it. */
export const START_AREA: Area = { near: 7, far: 14, apart: 8 };

export const SUNK_AREA: Area = { near: 12, far: Infinity, apart: 14 };

/** m; the middle is (0, 0). */
export const SEA = { width: 72, height: 42 };
