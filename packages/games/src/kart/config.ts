// The values of Kart worth tuning.

export const KART = {
  radius: 1,
  maxSpeed: 24,
  /** Extra top speed per place behind the leader, as a fraction of maxSpeed. */
  catchUp: 0.04,
  /** Places back beyond which catch-up grows no more. */
  catchUpPlaces: 3,
  accel: 18,
  brake: 30,
  reverseMax: 6,
  drag: 8,
  offRoadMax: 12,
  turnLow: 2.4,
  turnHigh: 1.05,
  deadZone: 0.08,
  boostMax: 36,
  spinDrag: 30,
  pushDecay: 6,
};

/**
 * A drift: braking at `speed` m/s or more with the stick past `on` starts it; letting go of the brake,
 * easing the stick below `on` or slowing under `end` ends it. The kart turns `turn` times as hard, and
 * loses `slow` m/s² with the gas held. Its nose points up to `slip` rad further into the turn than it
 * goes, reached in `ease` s: only drawn, so that the kart always goes where it is steered at once.
 */
export const DRIFT = {
  on: 0.3,
  speed: 12,
  end: 8,
  turn: 1.5,
  slow: 5,
  slip: 0.35,
  ease: 0.15,
};

/** m/s² the brake takes off the speed. */
export const BRAKE = { slow: 22 };

/**
 * Help for a player's hands, not for bots. With the stick let go, a kart less than `within` rad off the
 * way of the road straightens up along it at up to `turn` rad/s. Steering that already points it more
 * than `wide` rad off that way turns only `share` as hard, so that a stick held too long does not end
 * in the fence. The shortcut's board is straight and has none: there `wide` is `boardWide`, and the way
 * points back to its middle by `centre` rad for every m off it.
 */
export const HELP = {
  within: 0.7,
  turn: 0.9,
  wide: 0.35,
  share: 0.2,
  boardWide: 0.08,
  centre: 0.08,
};

/**
 * Flight seconds per m/s at launch, off the board's jump and off a kicker on the road (short, so a
 * car comes down before the next bend); fall duration; metres before the shortcut a faller restarts.
 */
export const JUMP = { airPerSpeed: 0.083, hopPerSpeed: 0.04, fallTime: 1, respawnBack: 8 };

/** A bomb hit: push (m/s, travels push / pushDecay metres), speed kept, seconds and height of the hop. */
export const BLAST = { push: 30, keep: 0.25, hopTime: 0.7, hopHeight: 2.2 };

export const ITEM = {
  boxRadius: 1.2,
  boxRespawn: 4,
  trapRadius: 0.8,
  trapBack: 2.5,
  maxTraps: 12,
  grace: 1,
  spin: 1,
  shield: 8,
  boost: 1.5,
  rocketSpeed: 40,
  rocketTurn: 3,
  rocketLife: 4,
  rocketRadius: 1,
};

export const RACE = {
  /** Karts on the grid: bots take the places players leave empty. */
  karts: 8,
  laps: 2,
  countdown: 3,
  finishTimeout: 30,
  step: 1 / 120,
  bump: 8,
  bumpKeep: 0.75,
  /** Running along the fence costs less than running into it: speed kept at a graze, and head on. */
  fenceKeep: [0.97, 0.5] as const,
  /** Rad it turns back along the road at most, on touching the fence. */
  fenceTurn: 0.35,
};

/**
 * The cat: seconds (from, to) it rests, then warns, then takes to jump across. Of those, `leap` in the
 * air at either end; between them it is down on the half of the road it came from.
 */
export const CAT = { rest: [6, 10] as const, warn: 1.5, out: 1.4, leap: 0.35 };

export const config = {
  /** Bots take the free places up to this many. */
  fillTo: RACE.karts,
};
