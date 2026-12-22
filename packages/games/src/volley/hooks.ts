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

/** `timeLeft` s of the match; below 0 while a tie is played off. */
export const worthOf = (crossings: number, timeLeft: number): 1 | 2 =>
  crossings >= HOOKS.hotAt || timeLeft <= HOOKS.rush ? 2 : 1;

/** What to multiply the flight time of a shot by. */
export const flightFactor = (crossings: number): number =>
  1 - HOOKS.speedUp * Math.min(crossings, HOOKS.maxSpeedUps);
