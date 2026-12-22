import { landing } from "./ball.ts";
import { isIn, sideOf } from "./court.ts";
import type { Team } from "./court.ts";
import { worthOf, HOOKS } from "./hooks.ts";
import { MATCH } from "./match.ts";
import type { VolleyMatch } from "./match.ts";
import { PLAYER } from "./player.ts";

/**
 * A deciding ball runs `slow` times as fast for `slowFor` s of real time, from `lead` s before it
 * comes down: less than the slow motion covers, so that one ball starts it once.
 */
export const PACE = { slow: 0.4, slowFor: 0.8, lead: 0.3 };

/** How fast the match runs against real time; `sinceBigMoment` = real seconds since one began. */
export function paceOf(sinceBigMoment: number): number {
  return sinceBigMoment < PACE.slowFor ? PACE.slow : 1;
}

/**
 * Turns the real seconds of a frame into seconds of the match, slowing for a deciding ball; call it
 * once a frame, before the match moves. `calm` = never slow.
 */
export function createPacer(match: VolleyMatch, calm: boolean): (real: number) => number {
  let sinceBig = Infinity;
  return (real) => {
    sinceBig += real;
    if (sinceBig >= PACE.slowFor && isDeciding(match)) {
      sinceBig = 0;
    }
    return real * paceOf(calm ? Infinity : sinceBig);
  };
}

const other = (team: Team): Team => (team === "left" ? "right" : "left");

/**
 * The ball is about to come down where nobody stands for it, and the point is a big one: the rally
 * is hot, or it ends the match.
 */
export function isDeciding(match: VolleyMatch): boolean {
  const { ball, touches } = match;
  if (match.phase !== "rally" || ball.vel.y >= 0) {
    return false;
  }
  const at = landing(ball);
  const side = sideOf(at.x);
  const reached = match.players.some(
    (p) =>
      p.team === side &&
      p.id !== touches.last &&
      p.mode === "stand" &&
      Math.hypot(p.pos.x - at.x, p.pos.z - at.z) <= PLAYER.reach,
  );
  if (at.time > PACE.lead || reached) {
    return false;
  }
  if (match.crossings >= HOOKS.hotAt) {
    return true;
  }
  const timeLeft = MATCH.length - (match.time + at.time);
  const winner = other(isIn(at.x, at.z) ? side : touches.team!);
  const score = match.score[winner] + worthOf(match.crossings, timeLeft);
  return timeLeft <= 0 && score !== match.score[other(winner)];
}
