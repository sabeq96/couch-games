export const config = {
  /** Bots take the free places up to this many. */
  fillTo: 4,
};

/** `reach` m across the sand, `bumpHeight` m up: how near the ball has to come. */
export const PLAYER = { speed: 5, jump: 5, height: 1.6, reach: 0.9, bumpHeight: 1.6 };

/** How near the net a player may stand. */
export const NET_GAP = 0.5;

/**
 * A dive moves at `speed` m/s for `time` s and plays a ball within `reach` m across the sand, which
 * then flies `lob` s. It ends on the sand: `missed` s without the ball, `saved` s with it.
 */
export const DIVE = { speed: 9, time: 0.35, reach: 1.4, missed: 0.8, saved: 0.3, lob: 1.9 };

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
 * A spike flies `slow` s at take-off down to `fast` s at the top of the jump, longer if the net asks
 * for it. With the stick pulled back past `pulled` it is a drop shot and flies `drop` s. `perfect` =
 * s either side of the top that count as the best moment. A ball met within `netZone` m of the net is
 * hit from at least `lift` m up, or it could only be lobbed over.
 */
export const ATTACK = {
  armed: 0.25,
  reach: 1.6,
  slow: 0.8,
  fast: 0.45,
  drop: 1.1,
  pulled: 0.5,
  perfect: 0.1,
  netZone: 1,
  lift: 2.6,
};

/**
 * A player in the air at most `near` m from the net blocks a ball crossing within `wide` m of them
 * across and no more than `above` m over their head. It comes back to `back` m from the net in
 * `flight` s.
 */
export const BLOCK = { near: 1.2, wide: 0.9, above: 0.5, back: 2.5, flight: 0.7 };

/**
 * `length` s of play; the server has `serveWait` s before the ball serves itself, and for `serveGrace` s after it their A does not
 * dive. `touches` = the most a side may take.
 */
export const MATCH = {
  step: 1 / 60,
  length: 240,
  serveWait: 3,
  serveGrace: 0.6,
  pointPause: 1.5,
  endPause: 2,
  touches: 3,
};

/**
 * From the `hotAt`th crossing of the net the ball is hot; each crossing shortens the flight of a shot
 * over the net by `speedUp`, at most `maxSpeedUps` times. In the last `rush` s every point is worth 2, as is one with
 * a hot ball. A super spike flies `super` s and keeps its receiver down for `knockDown` s.
 */
export const HOOKS = {
  hotAt: 6,
  speedUp: 0.05,
  maxSpeedUps: 8,
  rush: 30,
  super: 0.35,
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
 * A bumped ball flies `flight` s; the stick moves a pass by `nudge` m. Aimed balls stay `margin` m inside the side lines. A bump is clean from a player who
 * stood still for `still` s.
 */
export const TOUCH = { flight: 1.6, nudge: 1.5, margin: 0.5, still: 0.25 };

/**
 * A deciding ball runs `slow` times as fast for `slowFor` s of real time, from `lead` s before it
 * comes down: less than the slow motion covers, so that one ball starts it once.
 */
export const PACE = { slow: 0.4, slowFor: 0.8, lead: 0.3 };
