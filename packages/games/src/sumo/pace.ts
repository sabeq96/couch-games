import { PACE } from "./config.ts";

export { PACE };

/** How fast the match runs against real time; `sinceEnd` = real seconds since time ran out. */
export function paceOf(sinceEnd: number): number {
  return sinceEnd < PACE.slowFor ? PACE.slow : 1;
}
