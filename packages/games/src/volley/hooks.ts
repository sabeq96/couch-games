import { HOOKS, ODD } from "./config.ts";

export { HOOKS, ODD };

export type Kind = "ball" | "balloon" | "potato";

export const worthOf = (crossings: number): 1 | 2 => (crossings >= HOOKS.hotAt ? 2 : 1);

/** What to multiply the flight time of a shot by. */
export const flightFactor = (crossings: number): number =>
  1 - HOOKS.speedUp * Math.min(crossings, HOOKS.maxSpeedUps);
