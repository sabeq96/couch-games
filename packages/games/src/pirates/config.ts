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
  goal: 280,
  /** s a chest hops before it can be taken. */
  land: 1.6,
  radius: 1.2,
  /** m beyond its own size at which a ship takes a chest. */
  grab: 1.4,
  /** A full ram and a shot sink a ship. Fewer, and chests hardly stay with anyone. */
  health: 4,
  /** Until a sunk ship is back. */
  return: 2,
  /** Any speed after a bump. */
  maxSpeed: 22,
  /** `grip` = how fast (m/s²) the velocity follows the bow: less slides more. */
  sail: { speed: 8, turn: 8, grip: 38 },
  /**
   * `least` = share of the bar a press takes, `full` = s a full bar lasts, `refill` = s to fill it.
   * `help` = it turns by itself to meet a ship this close (rad) to where the stick points, `near` m away.
   */
  ram: {
    least: 0.25,
    full: 2,
    refill: 6,
    speed: 18,
    turn: 3,
    grip: 50,
    help: 25 * DEG,
    near: 10,
    /** A ram hits what is this close to the bow, either way. */
    bow: 75 * DEG,
    /** Speed at which the rammer goes back. */
    bounce: 10,
  },
  /**
   * `arc` = how wide each side fires. `help` = a dragged aim this close (rad) to where a cork would
   * meet a ship becomes that. A drag shorter than `tap` (share of a full one) is a tap.
   */
  shot: {
    reload: 1.5,
    speed: 12,
    range: 14,
    radius: 0.5,
    damage: 1,
    push: 6,
    arc: 120 * DEG,
    help: 30 * DEG,
    tap: 0.25,
  },
  /** What a ram does, from sailing speed to full ram speed; `damageAt` = m/s for 2 and for 3. */
  hit: { push: [6, 14], stun: [0.15, 0.35], damageAt: [11, 15] },
  /** `keep` = share of the speed left after a bounce; slower than `soft` into it slides along. */
  island: { keep: 0.6, soft: 6 },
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
