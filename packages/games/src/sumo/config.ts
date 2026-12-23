export const config = {
  /** Bots take the free places up to this many. */
  fillTo: 4,
};

// Metres, seconds, radians. A wrestler's mass is 1; the `mass` values multiply it.
export const SUMO = {
  step: 1 / 120,
  countdown: 3,
  /** `time` = s of fight; `final` = s shown after it; sudden death gives up after `suddenLimit`. */
  match: { time: 240, respawn: 3, suddenLimit: 60, final: 2.5 },
  radius: 1.2,
  startRadius: 7.2,
  /** Any speed after a shove or a bounce. */
  maxSpeed: 22,
  walk: { speed: 4, turn: 10 },
  /** `full` = s to full power; held past `dizzyAfter` he is stunned. */
  charge: { creep: 0.6, turn: 5, full: 1, dizzyAfter: 1.5 },
  launch: { min: 8, max: 18 },
  roll: { drag: 11, endSpeed: 3.5 },
  recover: 0.45,
  /** `mass` = how hard a stunned wrestler is to push. */
  stun: { time: 2, mass: 0.6 },
  /**
   * `hit` = what the hardest hit adds. A hit sends him `base` + `gain` × meter times as fast; a full
   * meter stuns and drops to `after`.
   */
  meter: { hit: 0.3, base: 0.8, gain: 1.2, after: 0.5 },
  /**
   * In the first `window` s of a charge, hits from within `angle` of his heading are blocked and
   * whoever rolled into him is stunned.
   */
  guard: { angle: (70 * Math.PI) / 180, window: 0.4, mass: 8, bounce: 0.5 },
  /**
   * A tap shorter than `tap` s. It reaches `reach` m beyond the two bodies and `angle` to either
   * side, sends at `speed`, adds `meter`, and keeps the slapper busy for `time`.
   */
  slap: { tap: 0.2, reach: 1.2, angle: Math.PI / 3, speed: 5, meter: 0.06, time: 0.35 },
  /**
   * A grabber holds for `time` s, swinging the victim `spins` times round at `hold` of their two
   * radii, then throws `far` + `farMeter` × meter metres in `flight` s.
   */
  grab: { time: 1, spins: 2, hold: 0.8, flight: 0.6, far: 9, farMeter: 9 },
  /** How fast (m/s²) feet can change the velocity: normally, after a shove. */
  grip: { walk: 30, knocked: 8.5 },
  /** Contacts slower than `minSpeed` only push. `bounce` = share of the speed that comes back. */
  shove: { minSpeed: 1, bounce: 0.2 },
  /** Walking stops this far inside the edge. */
  rim: 0.3,
  fall: { gravity: 25, gone: -30 },
  credit: 4,
  /** A roll leaves a mushroom `bounce` times as fast; anyone else who walks into one, at `kick` m/s. */
  mushroom: { radius: 1.05, bounce: 1.35, kick: 6, turn: 0.35 },
  /** When the outer section falls, and how long before that it warns. */
  platform: { dropAt: 180, warning: 3 },
};

/**
 * At most `max` tins, first after `first` s of fight and `again` s after one is gone. A new one
 * stands `margin` m inside the edge and `clear` m from everything else.
 */
export const TIN = { radius: 0.7, max: 2, first: 5, again: 10, clear: 2.5, margin: 1 };

export const ANCHOVY = { speed: 14, radius: 0.5, meter: 0.15 };

/**
 * The lid stands `inset` m inside the edge, first after `first` s of fight and `again` s after a
 * tilt. A strike warns for `warn` s, then the platform is down for `tip` s: everyone drifts at
 * `slide` m/s, building up over `ramp` s.
 */
export const LID = {
  radius: 0.9,
  inset: 1.1,
  first: 10,
  again: 15,
  warn: 2.5,
  tip: 5,
  ramp: 0.5,
  slide: 2.5,
};

export const PACE = {
  /** The end of the match, in slow motion for `slowFor` s of real time. */
  slow: 0.25,
  slowFor: 0.7,
};
