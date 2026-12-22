import type { SumoMatch } from "./match.ts";

export const PACE = {
  /** The last knockout of a round, in slow motion for `slowFor` s of real time. */
  slow: 0.25,
  slowFor: 0.7,
  /** While people only watch bots. */
  fast: 2.5,
};

/**
 * How fast the match runs against real time. `people` = ids that are not bots, `sinceLastOut` =
 * real seconds since the knockout that ended the round.
 */
export function paceOf(match: SumoMatch, people: Array<string>, sinceLastOut: number): number {
  if (sinceLastOut < PACE.slowFor) {
    return PACE.slow;
  }
  const watching =
    match.phase === "fight" &&
    !match.wrestlers.some((w) => w.mode !== "out" && people.includes(w.id));
  return watching ? PACE.fast : 1;
}
