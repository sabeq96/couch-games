export const config = {
  /** Bots take the free places up to this many. */
  fillTo: 4,
};

/**
 * A standing player plays a ball within an oval on the sand: `reach` m to either side, `deep` times
 * that toward and away from the camera, where the slant of the view hides distance. `bumpHeight` m up.
 * In the air they pass a ball only up to `jumpPass` m over their feet: higher up it is theirs to attack.
 * `airSpeed` m/s is how fast the stick carries them there.
 */
export const PLAYER = {
  speed: 5,
  airSpeed: 2.5,
  jump: 4.6,
  height: 1.6,
  reach: 1.1,
  deep: 1.25,
  bumpHeight: 1.7,
  jumpPass: 0.6,
};

/** How near the net a player may stand. */
export const NET_GAP = 0.5;

/**
 * A dive moves at `speed` m/s for `time` s. It plays a ball up to `height` m up and within `reach` m
 * of the body, which lies from `back` m behind its middle to `front` m ahead, arms out; the ball then
 * flies `lob` s. It goes for where the ball lands if the stick is at rest or points there, `aim` being the
 * cosine of the angle up to which it does. It ends on the sand: `missed` s without the ball, `saved` s with it.
 */
export const DIVE = {
  speed: 10,
  time: 0.35,
  aim: 0.5,
  reach: 1.1,
  back: 0.8,
  front: 1.2,
  height: 1.6,
  missed: 1.1,
  saved: 0.9,
  lob: 1.9,
};

/**
 * Help for the player whose ball it is, once it is at most `soon` s from the sand and `near` m from them: the
 * bear shuffles under it at `speed` m/s, on top of the stick, unless the stick points away: `away` is the
 * cosine of the angle past which it does. There is none against a power or perfect spike or a
 * block. The ball stays theirs until their team mate is `keep` m nearer.
 */
export const ASSIST = { soon: 1, near: 2.5, speed: 3, away: -0.3, keep: 0.5 };

/** A stick pushed less than this is at rest. */
export const STILL_STICK = 0.2;

/** `netBounce` = share of the speed along the court that comes back off the net. */
export const BALL = { radius: 0.3, gravity: 7.5, netBounce: 0.3 };

// Metres. x runs along the court with the net at 0, z is depth, toward the camera.
export const COURT = { halfLength: 8, halfWidth: 4, netHeight: 2, chase: 2 }; // chase: m a player may leave the court

/**
 * It walks `speed` m/s along the middle of a half, `x` m from the net, and trips a player within
 * `radius` m for `trip` s; then it leaves that one alone until `immune` s after the trip. It trips
 * nobody for the first `grace` s of a rally: they stand waiting for the serve.
 */
export const CRAB = { x: 4, speed: 1.2, radius: 0.6, trip: 0.6, immune: 6, grace: 2.5 };

/**
 * A press of A in the air counts for the rest of the jump and hits a ball within `reach` m of the raised
 * hand, held back to the best of the jump if the ball will still be in reach. A press on the sand under
 * one's ball jumps for it, once it would be met within `latest` rises of a jump.
 *
 * The best of a jump is within `perfect` s of its top. A spike hit there is stronger on a side's second and
 * third touch: on the second it is a power spike and flies `HOOKS.power` s, on the third a perfect one and
 * flies `HOOKS.super` s. Any other flies `slow` s at take-off down to `fast` s at the top of the jump,
 * longer if the net asks for it. A ball met within `netZone` m of the net is hit from at least `lift` m up,
 * or it could only be lobbed over.
 *
 * `line` m from the net a line is drawn on each half; it changes nothing.
 *
 * However the speed-ups add up, a spike or a block is at least `quickest` s on its way down, so that there is
 * time to answer it.
 */
export const ATTACK = {
  reach: 1.5,
  slow: 1.2,
  fast: 0.95,
  perfect: 0.2,
  latest: 1.6,
  netZone: 1,
  lift: 2.6,
  line: COURT.halfLength / 3,
  quickest: 0.5,
};

/**
 * A player in the air at most `near` m from the net blocks a ball crossing within `wide` m of them
 * across and no more than `above` m over their head. It comes back to `back` m from the net in
 * `flight` s.
 */
export const BLOCK = { near: 1.2, wide: 1.1, above: 0.6, back: 2.5, flight: 0.55 };

/**
 * The first side to `points` wins; the server has `serveWait` s before the ball serves itself. `touches` =
 * the most a side may take.
 */
export const MATCH = {
  step: 1 / 60,
  points: 10,
  serveWait: 3,
  pointPause: 1.5,
  endPause: 2,
  touches: 3,
};

/** A serve leaves `height` m up and flies `flight` s, longer if the net asks for it. */
export const SERVE = { height: 2.2, flight: 2.1 };

/**
 * From the `hotAt`th crossing of the net the ball is hot; each crossing shortens the flight of a shot
 * over the net by `speedUp`, at most `maxSpeedUps` times. A point with a hot ball is worth 2. A power spike flies `power` s, a perfect one `super` s; a
 * super one also keeps its receiver down for `knockDown` s.
 */
export const HOOKS = {
  hotAt: 6,
  speedUp: 0.05,
  maxSpeedUps: 5,
  power: 0.65,
  super: 0.55,
  knockDown: 1,
};

/**
 * After `every` points (from, to) the next serve is an odd ball, for one rally. `gravity` multiplies
 * the ball's: the same arcs, played slower or faster. `drift` m/s² pulls it to one side or the other.
 */
export const ODD = {
  every: [4, 6],
  balloon: { gravity: 0.55, drift: 1 },
  potato: { gravity: 1.7, drift: 0 },
};

/**
 * A bumped ball flies `flight` s; the stick moves a pass by `nudge` m. Aimed balls stay `margin` m
 * inside the side lines.
 *
 * A receive is clean, which is perfect, from a player within `sweet` m of where the ball was coming
 * down: it flies `perfectFlight` s to `netSpot` m from the net. Every m beyond `sweet` carries the pass
 * `spray` m past them, `most` at most, and takes `lower` s off its flight, down to `low` s.
 */
export const TOUCH = {
  flight: 1.9,
  nudge: 1.5,
  margin: 0.5,
  sweet: 0.4,
  perfectFlight: 2.1,
  netSpot: 1.5,
  spray: 1.5,
  most: 1,
  lower: 0.6,
  low: 1.7,
};

/**
 * For a dive that saves the ball the match runs `slow` times as fast for `slowFor` s of real time,
 * from at most `lead` s before the ball is down: less than the slow motion covers, so that one dive
 * starts it once.
 */
export const PACE = { slow: 0.6, slowFor: 0.8, lead: 0.3 };
