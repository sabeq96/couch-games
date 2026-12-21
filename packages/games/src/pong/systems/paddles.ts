import { Collider } from "@couch/engine";
import type { System, World } from "@couch/engine";
import { FIELD, PADDLE, S, paddleHeight, tiltToPaddleY } from "../rules.ts";
import { Match } from "../scripts/Match.ts";
import { Paddle } from "../scripts/Paddle.ts";

const isTilt = (data: unknown): data is { tilt: number } =>
  typeof data === "object" && data !== null && "tilt" in data && typeof data.tilt === "number";

/** Fits each paddle's collider to its height under the current effects. */
export function fitHitboxes(world: World, effects: Match["effects"]): void {
  for (const hitbox of world.all(Collider)) {
    const paddle = hitbox.get(Paddle);
    if (hitbox.params.group === "paddle" && paddle !== undefined) {
      hitbox.params.hz = (paddleHeight(effects, paddle.params.side) * S) / 2;
    }
  }
}

/** Each player's tilt sets their paddle's target; the paddle eases toward it, inside the field. */
export const paddles: System = (world, dt) => {
  const match = world.first(Match);
  if (match.winner) {
    return;
  }
  const follow = 1 - Math.exp(-dt / PADDLE.smoothing);
  for (const paddle of world.all(Paddle)) {
    const side = paddle.params.side;
    const player = world.players[side === "left" ? 0 : 1];
    const input = player && world.input<unknown>(player.id);
    if (isTilt(input)) {
      paddle.target = tiltToPaddleY(input.tilt);
    }
    const step = PADDLE.maxSpeed * dt;
    const delta = (paddle.target - paddle.y) * follow;
    const half = paddleHeight(match.effects, side) / 2;
    const y = paddle.y + Math.max(-step, Math.min(step, delta));
    paddle.y = Math.max(half, Math.min(FIELD.height - half, y));
  }
  fitHitboxes(world, match.effects);
};
