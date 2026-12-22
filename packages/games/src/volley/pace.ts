import { HOOKS } from "./hooks.ts";
import type { VolleyEvent } from "./match.ts";

/** A big moment runs `slow` times as fast for `slowFor` s of real time. */
export const PACE = { slow: 0.4, slowFor: 0.8 };

/** How fast the match runs against real time; `sinceBigMoment` = real seconds since the last one. */
export function paceOf(sinceBigMoment: number): number {
  return sinceBigMoment < PACE.slowFor ? PACE.slow : 1;
}

/** The winning point, or the point that ends a hot rally, is among `events`. */
export const isBigMoment = (events: ReadonlyArray<VolleyEvent>, crossings: number): boolean =>
  events.some((e) => e.type === "win" || (e.type === "point" && crossings >= HOOKS.hotAt));
