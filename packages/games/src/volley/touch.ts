import { clearingTime, landing, launch, stretch } from "./ball.ts";
import type { Ball, Vec3 } from "./ball.ts";
import { COURT, sideOf } from "./court.ts";
import type { Spot, Team } from "./court.ts";
import { NET_GAP, PLAYER } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH } from "./config.ts";

export { TOUCH };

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

/** Whether the ball is at the height at which this player bumps it, standing or jumping. */
function low(p: Player, { y }: Vec3): boolean {
  if (p.mode === "stand") {
    return y <= PLAYER.bumpHeight;
  }
  return p.mode === "air" && y >= p.y && y <= p.y + PLAYER.jumpPass;
}

/** Who bumps the ball now: the nearest of those under it, on the sand or in the air. */
export function bumper(players: Array<Player>, ball: Ball, touches: Touches): Player | undefined {
  if (ball.vel.y >= 0) {
    return undefined;
  }
  return nearest(
    players.filter(
      (p) =>
        low(p, ball.pos) &&
        p.id !== touches.last &&
        p.team === sideOf(ball.pos.x) &&
        across(p, ball.pos) <= PLAYER.reach,
    ),
    ball,
  );
}

/** m across the sand from a player to `spot`; depth counts for less, so that reach is an oval. */
export const across = (p: Player, spot: Spot): number =>
  Math.hypot(p.pos.x - spot.x, (p.pos.z - spot.z) / PLAYER.deep);

/** The one of `players` nearest the ball across the sand; of two as near, the lower id. */
export function nearest(players: Array<Player>, ball: Ball): Player | undefined {
  return players.sort(
    (a, b) => across(a, ball.pos) - across(b, ball.pos) || (a.id < b.id ? -1 : 1),
  )[0];
}

/** A pass to the team mate, nudged by the stick but kept on their side and inside the lines. */
export function passTarget(p: Player, mate: { pos: Spot }): Spot {
  const side = p.team === "left" ? -1 : 1;
  const out = (mate.pos.x + p.stick.x * TOUCH.nudge) * side;
  const depth = COURT.halfWidth - TOUCH.margin;
  return {
    x: side * clamp(out, NET_GAP, COURT.halfLength - TOUCH.margin),
    z: clamp(mate.pos.z + p.stick.z * TOUCH.nudge, -depth, depth),
  };
}

/** Where the ball at `from` comes down again when played straight up, on `team`'s side of the net. */
export function straightUp(team: Team, from: Spot): Spot {
  const side = team === "left" ? -1 : 1;
  return { x: side * Math.max(from.x * side, NET_GAP), z: from.z };
}

export interface Pass {
  to: Spot;
  /** Seconds. */
  flight: number;
  /** A perfect one. */
  clean: boolean;
}

/**
 * Where a pass goes and how long it flies, by how well its player is placed. With `shaken` it cannot
 * be perfect.
 */
export function receive(p: Player, mate: Player, ball: Ball, shaken = false): Pass {
  const side = p.team === "left" ? -1 : 1;
  const down = landing(ball);
  const dx = down.x - p.pos.x;
  const dz = down.z - p.pos.z;
  const away = Math.hypot(dx, dz);
  const over = Math.max(0, away - TOUCH.sweet);
  if (over === 0 && !shaken && p.stillFor >= TOUCH.still) {
    const out = Math.min(mate.pos.x * side, TOUCH.netSpot);
    const to = passTarget(p, { pos: { x: side * out, z: mate.pos.z } });
    return { to, flight: TOUCH.perfectFlight, clean: true };
  }
  const to = passTarget(p, mate);
  if (over > 0) {
    // Off their arms: on past them, and maybe over a line, but never over the net.
    const far = Math.min(over * TOUCH.spray, TOUCH.most) / away;
    to.x = side * clamp((to.x + dx * far) * side, NET_GAP, COURT.halfLength + 1);
    to.z = clamp(to.z + dz * far, -COURT.halfWidth - 1, COURT.halfWidth + 1);
  }
  return { to, flight: Math.max(TOUCH.low, TOUCH.flight - over * TOUCH.lower), clean: false };
}

/** Plays the ball up and onto `to`, in `flight` s or what the net asks for. */
export function bump(ball: Ball, to: Spot, flight: number = TOUCH.flight): void {
  const time = clearingTime(ball.pos, to, flight * stretch(ball), ball.gravity);
  ball.vel = launch(ball.pos, to, time, ball.gravity, ball.drift);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));
