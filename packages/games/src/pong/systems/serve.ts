import type { System } from "@couch/engine";
import { BASE_SPEED } from "../rules.ts";
import { mainBall } from "../scripts/Ball.ts";
import { Match } from "../scripts/Match.ts";

export const MAX_SERVE_ANGLE = Math.PI / 6; // 30°

/** After the serve delay, sends the ball from the centre toward a random side at base speed. */
export const serve: System = (world, dt) => {
  const match = world.first(Match);
  if (match.winner || match.serveTimer <= 0) {
    return;
  }
  match.serveTimer -= dt;
  if (match.serveTimer > 0) {
    return;
  }
  const ball = mainBall(world);
  const dir = world.random() < 0.5 ? -1 : 1;
  const angle = (world.random() * 2 - 1) * MAX_SERVE_ANGLE;
  ball.vx = dir * Math.cos(angle) * BASE_SPEED;
  ball.vy = Math.sin(angle) * BASE_SPEED;
  match.sinceServe = 0;
};
