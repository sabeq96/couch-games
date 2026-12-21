import type { System } from "@couch/engine";
import { POWERUP } from "../powerups.ts";
import type { MatchEvent } from "../rules.ts";
import { BALL_HALF, FIELD, ballSpeed } from "../rules.ts";
import { Ball } from "../scripts/Ball.ts";
import { Match } from "../scripts/Match.ts";

/**
 * Moves both balls at the rally's speed (bonus slower, boosted faster) and bounces them off the
 * walls. The main ball's bounce emits `wall`.
 */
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

    let wall: "top" | "bottom" | null = null;
    if (b.y < BALL_HALF) {
      b.y = BALL_HALF;
      wall = b.vy < 0 ? "top" : null;
      b.vy = Math.abs(b.vy);
    } else if (b.y > FIELD.height - BALL_HALF) {
      b.y = FIELD.height - BALL_HALF;
      wall = b.vy > 0 ? "bottom" : null;
      b.vy = -Math.abs(b.vy);
    }
    if (wall !== null && !b.params.bonus) {
      const event: MatchEvent = { type: "wall", wall };
      world.emit(event);
    }
  }
};
