import type { System } from "@couch/engine";
import { POWERUP } from "../powerups.ts";
import { BALL, FIELD, ballSpeed } from "../rules.ts";
import { Ball } from "../scripts/Ball.ts";
import { Match } from "../scripts/Match.ts";

const BALL_HALF = BALL.size / 2;

/** Moves both balls at the rally's speed (bonus slower, boosted faster) and bounces them off the walls. */
export const ballMotion: System = (world, dt) => {
  const match = world.first(Match);
  if (match.paused) {
    return;
  }
  match.sinceServe += dt;
  const base = ballSpeed(match.sinceServe);
  for (const b of world.all(Ball)) {
    if (!b.active) {
      continue;
    }
    const speed =
      base * (b.params.bonus ? POWERUP.bonusFactor : 1) * (b.boosted ? POWERUP.speedFactor : 1);
    const len = Math.hypot(b.vx, b.vy);
    b.vx = (b.vx / len) * speed;
    b.vy = (b.vy / len) * speed;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.y < BALL_HALF) {
      b.y = BALL_HALF;
      b.vy = Math.abs(b.vy);
    } else if (b.y > FIELD.height - BALL_HALF) {
      b.y = FIELD.height - BALL_HALF;
      b.vy = -Math.abs(b.vy);
    }
  }
};
