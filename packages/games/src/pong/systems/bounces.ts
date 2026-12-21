import type { System, World } from "@couch/engine";
import type { MatchEvent, Side } from "../rules.ts";
import { BALL_HALF, FIELD, PADDLE, SHIELD, other, paddleHeight } from "../rules.ts";
import { POWERUP, spendHit } from "../powerups.ts";
import { Ball } from "../scripts/Ball.ts";
import { Match } from "../scripts/Match.ts";
import { Paddle } from "../scripts/Paddle.ts";
import { Shield } from "../scripts/Shield.ts";
import { fitHitboxes } from "./paddles.ts";

const MAX_BOUNCE_ANGLE = Math.PI / 4; // 45°

/**
 * Balls touching a paddle leave at an angle set by where they hit; a shield sends a ball heading
 * out straight back once, then breaks. Each ball, in turn, checks paddles then shields.
 */
export const bounces: System = (world) => {
  const match = world.first(Match);
  if (match.paused) {
    return;
  }
  for (const ball of world.all(Ball)) {
    if (!ball.active) {
      continue;
    }
    world.root.updateMatrixWorld();
    for (const { a, b } of world.contacts("ball", "paddle")) {
      const paddle = b.owner(Paddle);
      if (a.owner(Ball) !== ball || paddle === undefined) {
        continue;
      }
      if (bounceOffPaddle(world, match, ball, paddle) && ball.params.bonus) {
        ball.hits++;
        if (ball.hits >= POWERUP.hits) {
          ball.active = false;
        }
      }
    }
    if (!ball.active) {
      continue;
    }
    world.root.updateMatrixWorld();
    for (const { a, b } of world.contacts("ball", "shield")) {
      const shield = b.owner(Shield);
      if (a.owner(Ball) === ball && shield !== undefined) {
        bounceOffShield(world, match, ball, shield.params.side);
      }
    }
  }
};

// Returns whether the paddle hit the ball.
function bounceOffPaddle(world: World, match: Match, b: Ball, paddle: Paddle): boolean {
  const side = paddle.params.side;
  const dir = side === "left" ? 1 : -1; // direction the ball leaves the paddle
  if (Math.sign(b.vx) === dir) {
    return false;
  } // already moving away
  const inner =
    side === "left" ? PADDLE.inset + PADDLE.width : FIELD.width - PADDLE.inset - PADDLE.width;
  const offset = b.y - paddle.y;
  const half = paddleHeight(match.effects, side) / 2;
  const speed = Math.hypot(b.vx, b.vy);
  const angle = Math.max(-1, Math.min(1, offset / half)) * MAX_BOUNCE_ANGLE;
  b.vx = dir * Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.x = inner + dir * BALL_HALF;
  b.hitter = side;
  const hit: MatchEvent = { type: "hit", side, x: b.x, y: b.y };
  world.emit(hit);
  // A paddle hit uses up the hitter's own effects and the opponent's small paddle.
  b.boosted = spendHit(match.effects[side], "speed");
  spendHit(match.effects[side], "big");
  spendHit(match.effects[side], "shield");
  spendHit(match.effects[other(side)], "small");
  fitHitboxes(world, match.effects);
  return true;
}

// The ball keeps its hitter.
function bounceOffShield(world: World, match: Match, b: Ball, side: Side): void {
  if (match.effects[side].shield === undefined) {
    return;
  }
  const dir = side === "left" ? 1 : -1; // direction the ball leaves the shield
  if (Math.sign(b.vx) === dir) {
    return;
  }
  const inner = SHIELD.x[side] + (dir * SHIELD.width) / 2;
  b.vx = -b.vx;
  b.x = inner + dir * BALL_HALF;
  delete match.effects[side].shield;
  const save: MatchEvent = { type: "shieldSave", side, x: b.x, y: b.y };
  world.emit(save);
}
