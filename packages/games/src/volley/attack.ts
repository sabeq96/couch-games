import { BALL, clearingTime, hurry, launch, stretch } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { COURT, sideOf } from "./court.ts";
import type { Spot, Team } from "./court.ts";
import { HOOKS } from "./hooks.ts";
import { DIVE, PLAYER } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH, across, nearest } from "./touch.ts";
import type { Touches } from "./touch.ts";

export { DIVE };

/**
 * A press of A in the air counts for `armed` s, and hits a ball within `reach` m of the raised hand.
 * A spike flies `slow` s at take-off down to `fast` s at the top of the jump, longer if the net asks
 * for it. With the stick pulled back past `pulled` it is a drop shot and flies `drop` s. `perfect` =
 * s either side of the top that count as the best moment. A ball met within `netZone` m of the net is
 * hit from at least `lift` m up, or it could only be lobbed over.
 */
export const ATTACK = {
  armed: 0.25,
  reach: 1.6,
  slow: 0.8,
  fast: 0.45,
  drop: 1.1,
  pulled: 0.5,
  perfect: 0.1,
  netZone: 1,
  lift: 2.6,
};

/**
 * A player in the air at most `near` m from the net blocks a ball crossing within `wide` m of them
 * across and no more than `above` m over their head. It comes back to `back` m from the net in
 * `flight` s.
 */
export const BLOCK = { near: 1.2, wide: 0.9, above: 0.5, back: 2.5, flight: 0.7 };

/** The stick moves a shot over the net by `depth` of a half. */
const AIM = { depth: 0.4 };

const toward = (team: Team): number => (team === "left" ? 1 : -1);

/** A shot over the net: stick toward the opponents is deep, at rest the middle of their half. */
export function aimOf(team: Team, stick: Spot): Spot {
  const over = toward(team);
  return {
    x: over * COURT.halfLength * (0.5 + AIM.depth * stick.x * over),
    z: stick.z * (COURT.halfWidth - TOUCH.margin),
  };
}

/** 1 at the top of the jump, 0 at take-off and back on the sand. */
export const spikePower = (p: Player): number => Math.max(0, 1 - Math.abs(p.vy) / PLAYER.jump);

const mayPlay = (p: Player, ball: Ball, touches: Touches): boolean =>
  p.id !== touches.last && p.team === sideOf(ball.pos.x);

/** Who attacks the ball now: the nearest of those who pressed A and reach it. */
export function spiker(players: Array<Player>, ball: Ball, touches: Touches): Player | undefined {
  const { pos } = ball;
  return nearest(
    players.filter(
      (p) =>
        p.mode === "air" &&
        p.armed > 0 &&
        mayPlay(p, ball, touches) &&
        Math.hypot(across(p, ball), pos.y - p.y - PLAYER.height) <= ATTACK.reach,
    ),
    ball,
  );
}

/**
 * Hits the ball over, where the stick aims. `quicker` multiplies the flight time. With `charged`,
 * anything but a drop shot is a super spike. Both speed up the arc that clears the net.
 */
export function spike(ball: Ball, p: Player, quicker: number, charged: boolean) {
  const power = spikePower(p);
  const drop = p.stick.x * toward(p.team) <= -ATTACK.pulled;
  const big = charged && !drop;
  const to = aimOf(p.team, p.stick);
  if (Math.abs(ball.pos.x) < ATTACK.netZone) {
    ball.pos.y = Math.max(ball.pos.y, ATTACK.lift);
  }
  const wanted = drop ? ATTACK.drop : ATTACK.slow + (ATTACK.fast - ATTACK.slow) * power;
  const time = clearingTime(ball.pos, to, wanted * stretch(ball), ball.gravity);
  ball.vel = launch(ball.pos, to, time, ball.gravity, ball.drift);
  hurry(ball, big ? Math.min(1, HOOKS.super / time) : quicker);
  return { power, drop, big };
}

/** Who blocks a ball that has just come over the net. */
export function blocker(players: Array<Player>, ball: Ball): Player | undefined {
  const { pos } = ball;
  return nearest(
    players.filter(
      (p) =>
        p.mode === "air" &&
        p.team === sideOf(pos.x) &&
        Math.abs(p.pos.x) <= BLOCK.near &&
        Math.abs(p.pos.z - pos.z) <= BLOCK.wide &&
        pos.y >= p.y &&
        pos.y <= p.y + PLAYER.height + BLOCK.above,
    ),
    ball,
  );
}

/** Puts the ball back on the side it came from, on its way down there. */
export function rebound(ball: Ball, p: Player, quicker: number): void {
  const back = toward(p.team); // the opponents' side
  ball.pos.x = back * BALL.radius;
  const depth = COURT.halfWidth - TOUCH.margin;
  const to = { x: back * BLOCK.back, z: Math.max(-depth, Math.min(depth, ball.pos.z)) };
  ball.vel = launch(ball.pos, to, BLOCK.flight * stretch(ball), ball.gravity, ball.drift);
  hurry(ball, quicker);
}

/** Who plays the ball out of a dive. */
export function diver(players: Array<Player>, ball: Ball, touches: Touches): Player | undefined {
  if (ball.vel.y >= 0 || ball.pos.y > PLAYER.bumpHeight) {
    return undefined;
  }
  return nearest(
    players.filter(
      (p) => p.mode === "dive" && mayPlay(p, ball, touches) && across(p, ball) <= DIVE.reach,
    ),
    ball,
  );
}
