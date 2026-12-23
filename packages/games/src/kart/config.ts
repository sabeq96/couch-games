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
  turnHigh: 1.3,
  deadZone: 0.08,
  boostMax: 36,
  spinDrag: 30,
  pushDecay: 6,
};

/**
 * A drift: the stick pushed past `on` at `speed` m/s or more starts it; easing below `off` or slowing
 * under `end` ends it. Drifting turns `turn` times as hard and slides the kart `slip` rad, reached in
 * `ease` s.
 */
export const DRIFT = {
  on: 0.85,
  off: 0.6,
  speed: 15,
  end: 10,
  turn: 1.35,
  slip: 0.3,
  ease: 0.15,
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
  laps: 3,
  countdown: 3,
  finishTimeout: 30,
  step: 1 / 120,
  bump: 8,
  bumpKeep: 0.6,
};

/** The cat: seconds (from, to) it rests, then warns, then has its paw out. */
export const CAT = { rest: [6, 10] as const, warn: 1.5, out: 1.2 };

export const config = {
  /** Bots take the free places up to this many. */
  fillTo: RACE.karts,
};
