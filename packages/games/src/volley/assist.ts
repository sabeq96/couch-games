import { landing, meeting } from "./ball.ts";
import type { Ball, Landing } from "./ball.ts";
import { isIn, sideOf } from "./court.ts";
import { ASSIST, STILL_STICK } from "./config.ts";
import { PLAYER, slide } from "./player.ts";
import type { Player } from "./player.ts";
import { across } from "./touch.ts";
import type { Touches } from "./touch.ts";

export { ASSIST };

/**
 * Whose ball it is: the nearest to where it comes down of those who may play it. `now` = who it was a
 * moment ago; it stays theirs unless the other is clearly nearer, so that it does not flicker. Nobody's
 * when it comes over and out.
 */
export function takerOf(
  players: ReadonlyArray<Player>,
  at: Landing,
  touches: Touches,
  now: Player | null,
): Player | null {
  const side = sideOf(at.x);
  if (touches.count === 0 && !isIn(at.x, at.z)) {
    return null;
  }
  const away = (p: Player) => across(p, at) - (p === now ? ASSIST.keep : 0);
  let taker: Player | null = null;
  for (const p of players) {
    const may = p.team === side && p.id !== touches.last && p.mode !== "down";
    if (may && (!taker || away(p) < away(taker))) {
      taker = p;
    }
  }
  return taker;
}

/** Whether a bear gets under its ball without its player walking there; `helped` = it may shuffle. */
export function comes(p: Player, ball: Ball, helped: boolean): boolean {
  const at = landing(ball);
  const far = helped ? ASSIST.speed * Math.min(at.time, ASSIST.soon) : 0;
  return across(p, at) <= PLAYER.reach + far;
}

/**
 * Carries a bear the last bit to its ball, unless its player steers clearly away. In the air it goes to
 * where the ball comes down to its hand, and once they have swung the stick only aims.
 */
export function shuffle(p: Player, ball: Ball, dt: number): void {
  const up = p.mode === "air";
  const to = (up && meeting(ball, p.y + PLAYER.height)) || landing(ball);
  const dx = to.x - p.pos.x;
  const dz = to.z - p.pos.z;
  const far = Math.hypot(dx, dz);
  if ((p.mode !== "stand" && !up) || to.time > ASSIST.soon || far > ASSIST.near || far < 1e-6) {
    return;
  }
  const push = Math.hypot(p.stick.x, p.stick.z);
  const toward = (p.stick.x * dx + p.stick.z * dz) / far;
  if (!p.armed && push >= STILL_STICK && toward < ASSIST.away * push) {
    return;
  }
  slide(p, { x: dx / far, z: dz / far }, Math.min(far, ASSIST.speed * dt));
}
