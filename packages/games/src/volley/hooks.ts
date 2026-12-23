import { HOOKS, ODD } from "./config.ts";

export { HOOKS, ODD };

export type Kind = "ball" | "balloon" | "potato";

/** `timeLeft` s of the match; below 0 while a tie is played off. */
export const worthOf = (crossings: number, timeLeft: number): 1 | 2 =>
  crossings >= HOOKS.hotAt || timeLeft <= HOOKS.rush ? 2 : 1;

/** What to multiply the flight time of a shot by. */
export const flightFactor = (crossings: number): number =>
  1 - HOOKS.speedUp * Math.min(crossings, HOOKS.maxSpeedUps);
