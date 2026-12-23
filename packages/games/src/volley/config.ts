export const config = {
  /** Bots take the free places up to this many. */
  fillTo: 4,
};

/**
 * A standing player plays a ball within an oval on the sand: `reach` m to either side, `deep` times
 * that toward and away from the camera, where the slant of the view hides distance. `bumpHeight` m up.
 * In the air they pass a ball only up to `jumpPass` m over their feet: higher up it is theirs to attack.
 */
export const PLAYER = {
  speed: 5,
  jump: 5,
  height: 1.6,
  reach: 0.8,
  deep: 1.25,
  bumpHeight: 1.7,
  jumpPass: 1.2,
};

/** How near the net a player may stand. */
export const NET_GAP = 0.5;

/**
 * A dive moves at `speed` m/s for `time` s. It plays a ball up to `height` m up and within `reach` m
 * of the body, which lies from `back` m behind its middle to `front` m ahead, arms out; the ball then
 * flies `lob` s. It ends on the sand: `missed` s without the ball, `saved` s with it.
 */
export const DIVE = {
  speed: 9,
  time: 0.35,
  reach: 0.8,
  back: 0.8,
  front: 1.2,
  height: 1.4,
  missed: 1.1,
  saved: 0.9,
  lob: 1.9,
};

/** A stick pushed less than this is at rest. */
export const STILL_STICK = 0.2;

/** `netBounce` = share of the speed along the court that comes back off the net. */
export const BALL = { radius: 0.3, gravity: 9, netBounce: 0.3 };

// Metres. x runs along the court with the net at 0, z is depth, toward the camera.
export const COURT = { halfLength: 8, halfWidth: 4, netHeight: 2, chase: 2 }; // chase: m a player may leave the court

/**
 * It walks `speed` m/s along the middle of a half, `x` m from the net, and trips a player within
 * `radius` m for `trip` s; then it leaves that one alone until `immune` s after the trip. It trips
 * nobody for the first `grace` s of a rally: they stand waiting for the serve.
 */
export const CRAB = { x: 4, speed: 1.2, radius: 0.6, trip: 0.8, immune: 2, grace: 2.5 };

/**
 * A press of A in the air counts for `armed` s, and hits a ball within `reach` m of the raised hand.
 * A spike pressed within `perfect` s of the top of the jump is stronger on a side's second and third touch:
 * on the second it is a power spike and flies `HOOKS.power` s, on the third a perfect one and flies
 * `HOOKS.super` s. Any other flies `slow` s at take-off down to `fast` s at the top of the jump, longer if the net asks
 * for it. With the stick pulled back past `pulled` it is a drop shot and flies `drop` s. A ball met within `netZone` m of the net is
 * hit from at least `lift` m up, or it could only be lobbed over.
 *
 * `line` m from the net a line is drawn on each half; it changes nothing.
 *
 * However the speed-ups add up, a spike or a block is at least `quickest` s on its way down, so that there is
 * time to answer it.
 */
export const ATTACK = {
  armed: 0.25,
  reach: 1.3,
  slow: 0.9,
  fast: 0.65,
  drop: 1.1,
  pulled: 0.5,
  perfect: 0.2,
  netZone: 1,
  lift: 2.6,
  line: COURT.halfLength / 3,
  quickest: 0.45,
};

/**
 * A player in the air at most `near` m from the net blocks a ball crossing within `wide` m of them
 * across and no more than `above` m over their head. It comes back to `back` m from the net in
 * `flight` s.
 */
export const BLOCK = { near: 1.2, wide: 0.8, above: 0.4, back: 2.5, flight: 0.7 };

/**
 * The first side to `points` wins; the server has `serveWait` s before the ball serves itself, and for `serveGrace` s after it their A does not
 * dive. `touches` = the most a side may take.
 */
export const MATCH = {
  step: 1 / 60,
  points: 10,
  serveWait: 3,
  serveGrace: 0.6,
  pointPause: 1.5,
  endPause: 2,
  touches: 3,
};

/**
 * From the `hotAt`th crossing of the net the ball is hot; each crossing shortens the flight of a shot
 * over the net by `speedUp`, at most `maxSpeedUps` times. A point with a hot ball is worth 2. A power spike flies `power` s, a perfect one `super` s; a
 * super one also keeps its receiver down for `knockDown` s.
 */
export const HOOKS = {
  hotAt: 6,
  speedUp: 0.05,
  maxSpeedUps: 8,
  power: 0.58,
  super: 0.52,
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
 * A receive is clean, which is perfect, from a player who stood still for `still` s within `sweet` m
 * of where the ball was coming down: it flies `perfectFlight` s to `netSpot` m from the net. Every m
 * beyond `sweet` carries the pass `spray` m past them, `most` at most, and takes `lower` s off its
 * flight, down to `low` s.
 */
export const TOUCH = {
  flight: 1.6,
  nudge: 1.5,
  margin: 0.5,
  still: 0.25,
  sweet: 0.35,
  perfectFlight: 1.8,
  netSpot: 1.5,
  spray: 4,
  most: 2.5,
  lower: 1,
  low: 1.2,
};

/**
 * For a dive that saves the ball the match runs `slow` times as fast for `slowFor` s of real time,
 * from at most `lead` s before the ball is down: less than the slow motion covers, so that one dive
 * starts it once.
 */
export const PACE = { slow: 0.6, slowFor: 0.8, lead: 0.3 };
