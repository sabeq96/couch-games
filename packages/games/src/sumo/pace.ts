export const PACE = {
  /** The end of the match, in slow motion for `slowFor` s of real time. */
  slow: 0.25,
  slowFor: 0.7,
};

/** How fast the match runs against real time; `sinceEnd` = real seconds since time ran out. */
export function paceOf(sinceEnd: number): number {
  return sinceEnd < PACE.slowFor ? PACE.slow : 1;
}
