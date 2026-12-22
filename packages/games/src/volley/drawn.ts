import type { Vec3 } from "./ball.ts";
import type { VolleyMatch } from "./match.ts";

/** Where the ball is drawn: between the last two steps. */
export const drawnBall = (match: VolleyMatch, out: Vec3): Vec3 =>
  blend(match.before.ball, match.ball.pos.x, match.ball.pos.y, match.ball.pos.z, match, out);

/** Where the player `index` is drawn. */
export function drawnPlayer(match: VolleyMatch, index: number, out: Vec3): Vec3 {
  const p = match.players[index];
  return blend(match.before.players[index], p.pos.x, p.y, p.pos.z, match, out);
}

function blend(
  from: Vec3,
  x: number,
  y: number,
  z: number,
  { fraction }: VolleyMatch,
  out: Vec3,
): Vec3 {
  out.x = from.x + (x - from.x) * fraction;
  out.y = from.y + (y - from.y) * fraction;
  out.z = from.z + (z - from.z) * fraction;
  return out;
}
