import { landing } from "./ball.ts";
import { sideOf } from "./court.ts";
import type { Spot } from "./court.ts";
import type { VolleyMatch } from "./match.ts";
import { DIVE, fromBody } from "./player.ts";
import type { Player } from "./player.ts";
import { PACE } from "./config.ts";

export { PACE };

/** How fast the match runs against real time; `sinceBigMoment` = real seconds since one began. */
export function paceOf(sinceBigMoment: number): number {
  return sinceBigMoment < PACE.slowFor ? PACE.slow : 1;
}

export interface Pacer {
  /** Seconds of the match for `real` seconds of a frame. */
  step(real: number): number;
  /** Where to look while it is slowed. */
  focus: Spot | null;
}

/**
 * Slows the match for a dive that saves the ball; call `step` once a frame, before the match moves.
 * `calm` = never slow.
 */
export function createPacer(match: VolleyMatch, calm: boolean): Pacer {
  let sinceBig = Infinity;
  /** Whose dive is being shown, so that one dive starts it once. */
  let shown: Player | null = null;
  const pacer: Pacer = {
    focus: null,
    step(real) {
      sinceBig += real;
      const diver = calm ? undefined : saving(match);
      if (diver && diver !== shown) {
        sinceBig = 0;
        shown = diver;
      } else if (shown && shown.mode === "stand") {
        shown = null;
      }
      pacer.focus = sinceBig < PACE.slowFor && shown ? shown.pos : null;
      return real * paceOf(sinceBig);
    },
  };
  return pacer;
}

/** The diver who has just reached the ball, or is about to. */
export function saving(match: VolleyMatch): Player | undefined {
  const { ball, touches } = match;
  if (match.phase !== "rally") {
    return undefined;
  }
  const at = landing(ball);
  const side = sideOf(at.x);
  return match.players.find((p) => {
    if (p.mode !== "dive") {
      return false;
    }
    if (p.downFor === DIVE.saved) {
      return true; // they have it
    }
    // Their body as it will be: further on by what is left of the slide before the ball is down.
    const far = DIVE.speed * Math.max(0, Math.min(at.time, DIVE.time - p.modeFor));
    const then = { x: at.x - p.heading.x * far, z: at.z - p.heading.z * far };
    return (
      ball.vel.y < 0 &&
      at.time <= PACE.lead &&
      p.team === side &&
      p.id !== touches.last &&
      Math.min(fromBody(p, at), fromBody(p, then)) <= DIVE.reach
    );
  });
}
