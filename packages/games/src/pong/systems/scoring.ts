import type { System, World } from "@couch/engine";
import { POWERUP } from "../powerups.ts";
import type { MatchEvent, Side } from "../rules.ts";
import { BALL, FIELD, SERVE_DELAY } from "../rules.ts";
import type { Ball } from "../scripts/Ball.ts";
import { bonusBall, mainBall } from "../scripts/Ball.ts";
import { Match } from "../scripts/Match.ts";
import { PowerUp } from "../scripts/PowerUp.ts";

const BALL_HALF = BALL.size / 2;
const other = (side: Side): Side => (side === "left" ? "right" : "left");

// The side whose edge the ball has fully passed, if any.
function outSide(b: Ball): Side | null {
  if (b.x + BALL_HALF < 0) {
    return "left";
  }
  if (b.x - BALL_HALF > FIELD.width) {
    return "right";
  }
  return null;
}

/**
 * The main ball past a side scores for the other side. The bonus ball scores for its owner past
 * the opponent and just goes away past its owner. At most one point per substep: a point resets
 * both balls.
 */
export const scoring: System = (world) => {
  const match = world.first(Match);
  if (match.paused) {
    return;
  }
  const out = outSide(mainBall(world));
  if (out) {
    point(world, match, other(out));
    return;
  }
  const bonus = bonusBall(world);
  const bonusOut = bonus.active ? outSide(bonus) : null;
  if (bonusOut && bonus.owner) {
    if (bonusOut === bonus.owner) {
      bonus.active = false;
    } else {
      point(world, match, bonus.owner);
    }
  }
};

// Every point starts fresh: balls at the centre, no effects, no power-up, a new serve delay.
function point(world: World, match: Match, side: Side): void {
  match.score[side]++;
  const event: MatchEvent = { type: "point", side };
  world.emit(event);
  mainBall(world).reset();
  bonusBall(world).reset();
  match.effects = { left: {}, right: {} };
  match.serveTimer = SERVE_DELAY;
  world.first(PowerUp).active = false;
  match.spawnTimer = POWERUP.firstDelay;
}
