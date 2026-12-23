import { BALL, clearingTime, hurry, landing, launch, stretch } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { COURT, sideOf } from "./court.ts";
import type { Spot, Team } from "./court.ts";
import { HOOKS } from "./hooks.ts";
import { DIVE, PLAYER, fromBody } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH, across, nearest } from "./touch.ts";
import type { Touches } from "./touch.ts";
import { ATTACK, BLOCK } from "./config.ts";

export { ATTACK, BLOCK };

export { DIVE };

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

/** Slows a ball that would be down too soon to answer. */
function answerable(ball: Ball): void {
  const { time } = landing(ball);
  if (time < ATTACK.quickest) {
    hurry(ball, ATTACK.quickest / time);
  }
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
        Math.hypot(across(p, pos), pos.y - p.y - PLAYER.height) <= ATTACK.reach,
    ),
    ball,
  );
}

/**
 * Hits the ball over, where the stick aims. `quicker` multiplies the flight time. A drop shot is never stronger. Otherwise a `strength` flies at its own speed:
 * `super` for a perfect one, which is `big`, `power` for a power one. Both speed up the arc that clears
 * the net.
 */
export function spike(ball: Ball, p: Player, quicker: number, strength: "power" | "super" | null) {
  const power = spikePower(p);
  const drop = p.stick.x * toward(p.team) <= -ATTACK.pulled;
  const strong = drop ? null : strength;
  const big = strong === "super";
  const powered = strong === "power";
  const to = aimOf(p.team, p.stick);
  if (Math.abs(ball.pos.x) < ATTACK.netZone) {
    ball.pos.y = Math.max(ball.pos.y, ATTACK.lift);
  }
  const wanted = drop ? ATTACK.drop : ATTACK.slow + (ATTACK.fast - ATTACK.slow) * power;
  const time = clearingTime(ball.pos, to, wanted * stretch(ball), ball.gravity);
  ball.vel = launch(ball.pos, to, time, ball.gravity, ball.drift);
  hurry(ball, strong ? Math.min(1, HOOKS[strong] / time) : quicker);
  answerable(ball);
  return { power, drop, big, powered };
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
  answerable(ball);
}

/** Who plays the ball out of a dive. */
export function diver(players: Array<Player>, ball: Ball, touches: Touches): Player | undefined {
  if (ball.vel.y >= 0 || ball.pos.y > DIVE.height) {
    return undefined;
  }
  return nearest(
    players.filter(
      (p) => p.mode === "dive" && mayPlay(p, ball, touches) && fromBody(p, ball.pos) <= DIVE.reach,
    ),
    ball,
  );
}
