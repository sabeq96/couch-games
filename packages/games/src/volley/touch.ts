import { clearingTime, launch } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { COURT, sideOf } from "./court.ts";
import type { Spot, Team } from "./court.ts";
import { NET_GAP, PLAYER } from "./player.ts";
import type { Player } from "./player.ts";

/**
 * A bumped ball flies `flight` s; the stick moves a pass by `nudge` m, and a shot over by `depth` of
 * a half. Aimed balls stay `margin` m inside the side lines. A bump is clean from a player who
 * stood still for `still` s.
 */
export const TOUCH = { flight: 1.3, nudge: 1.5, depth: 0.4, margin: 0.5, still: 0.25 };

export interface Touches {
  /** Of whoever touched last. */
  team: Team | null;
  /** Touches since the ball came over to that team. */
  count: number;
  last: string | null;
}

export const noTouches = (): Touches => ({ team: null, count: 0, last: null });

export function touch(touches: Touches, p: Player): void {
  touches.count = touches.team === p.team ? touches.count + 1 : 1;
  touches.team = p.team;
  touches.last = p.id;
}

/** The ball has crossed the net. */
export function crossed(touches: Touches): void {
  touches.count = 0;
}

/** Who bumps the ball now: the nearest of those standing under it. */
export function bumper(players: Array<Player>, ball: Ball, touches: Touches): Player | undefined {
  if (ball.vel.y >= 0 || ball.pos.y > PLAYER.bumpHeight) {
    return undefined;
  }
  const away = (p: Player): number => Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z);
  return players
    .filter(
      (p) =>
        p.mode === "stand" &&
        p.id !== touches.last &&
        p.team === sideOf(ball.pos.x) &&
        away(p) <= PLAYER.reach,
    )
    .sort((a, b) => away(a) - away(b))[0];
}

/** A pass to the team mate, nudged by the stick but kept on their side and inside the lines. */
export function passTarget(p: Player, mate: Player): Spot {
  const side = p.team === "left" ? -1 : 1;
  const out = (mate.pos.x + p.stick.x * TOUCH.nudge) * side;
  const depth = COURT.halfWidth - TOUCH.margin;
  return {
    x: side * clamp(out, NET_GAP, COURT.halfLength - TOUCH.margin),
    z: clamp(mate.pos.z + p.stick.z * TOUCH.nudge, -depth, depth),
  };
}

/** A shot over the net: stick toward the opponents is deep, at rest the middle of their half. */
export function aim(team: Team, stick: Spot): Spot {
  const over = team === "left" ? 1 : -1;
  return {
    x: over * COURT.halfLength * (0.5 + TOUCH.depth * stick.x * over),
    z: stick.z * (COURT.halfWidth - TOUCH.margin),
  };
}

/** Plays the ball up and onto `to`; says whether it was clean. */
export function bump(ball: Ball, p: Player, to: Spot): boolean {
  const time = clearingTime(ball.pos, to, TOUCH.flight, ball.gravity);
  ball.vel = launch(ball.pos, to, time, ball.gravity);
  return p.stillFor >= TOUCH.still;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));
