import { BALL, clearingTime, hurry, landing, launch, stretch } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { COURT, sideOf } from "./court.ts";
import type { Spot, Team } from "./court.ts";
import { HOOKS } from "./hooks.ts";
import { DIVE, PLAYER, fromBody } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH, across, nearest } from "./touch.ts";
import type { Touches } from "./touch.ts";
import { ATTACK, BLOCK, MATCH } from "./config.ts";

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

/**
 * Whether the hand of someone in the air reaches the ball `t` s from now, on their side of the net and no
 * less than `above` m over their feet.
 */
function reaches(p: Player, { pos, vel, gravity, drift }: Ball, t: number, above = 0): boolean {
  const hand = p.y + p.vy * t - (BALL.gravity * t * t) / 2 + PLAYER.height;
  const at = {
    x: pos.x + vel.x * t,
    y: pos.y + vel.y * t - (gravity * t * t) / 2,
    z: pos.z + vel.z * t + (drift * t * t) / 2,
  };
  return (
    sideOf(at.x) === p.team &&
    at.y > hand - PLAYER.height + above &&
    Math.hypot(across(p, at), at.y - hand) <= ATTACK.reach
  );
}

/** Whether the jump is at its best: near enough to the top. */
export const atBest = (p: Player): boolean => Math.abs(p.vy) / BALL.gravity <= ATTACK.perfect;

/**
 * Whether the swing is held back: on the way up, with the ball still in reach at the best of the jump, and
 * not so low by then that it would have been bumped.
 */
function waits(p: Player, ball: Ball): boolean {
  const t = p.vy / BALL.gravity - ATTACK.perfect;
  return t > 0 && reaches(p, ball, t, PLAYER.jumpPass + BALL.radius);
}

/** Whether someone on the sand meets the ball in the air if they jump now. */
export function meets(p: Player, ball: Ball): boolean {
  const up = { ...p, y: 0, vy: PLAYER.jump };
  const top = PLAYER.jump / BALL.gravity;
  for (let t = top / 2; t <= top * ATTACK.latest; t += MATCH.step) {
    if (reaches(up, ball, t)) {
      return true;
    }
  }
  return false;
}

/** Who attacks the ball now: the nearest of those who pressed A and reach it. */
export function spiker(players: Array<Player>, ball: Ball, touches: Touches): Player | undefined {
  return nearest(
    players.filter(
      (p) =>
        p.mode === "air" &&
        p.armed &&
        mayPlay(p, ball, touches) &&
        reaches(p, ball, 0) &&
        !waits(p, ball),
    ),
    ball,
  );
}

/**
 * Hits the ball over, where the stick aims. `quicker` multiplies the flight time. A `strength` flies at its own speed:
 * `super` for a perfect one, which is `big`, `power` for a power one. Both speed up the arc that clears
 * the net.
 */
export function spike(ball: Ball, p: Player, quicker: number, strength: "power" | "super" | null) {
  const power = spikePower(p);
  const big = strength === "super";
  const powered = strength === "power";
  const to = aimOf(p.team, p.stick);
  if (Math.abs(ball.pos.x) < ATTACK.netZone) {
    ball.pos.y = Math.max(ball.pos.y, ATTACK.lift);
  }
  const wanted = ATTACK.slow + (ATTACK.fast - ATTACK.slow) * power;
  const time = clearingTime(ball.pos, to, wanted * stretch(ball), ball.gravity);
  ball.vel = launch(ball.pos, to, time, ball.gravity, ball.drift);
  hurry(ball, strength ? Math.min(1, HOOKS[strength] / time) : quicker);
  answerable(ball);
  return { power, big, powered };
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
