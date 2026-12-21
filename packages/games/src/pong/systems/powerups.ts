import type { System, World } from "@couch/engine";
import type { PowerUpKind } from "../powerups.ts";
import { POWERUP } from "../powerups.ts";
import type { MatchEvent, Side } from "../rules.ts";
import { FIELD } from "../rules.ts";
import { Ball, bonusBall, mainBall } from "../scripts/Ball.ts";
import { Match } from "../scripts/Match.ts";
import { PowerUp } from "../scripts/PowerUp.ts";
import { MAX_SERVE_ANGLE } from "./serve.ts";

const KINDS: Array<PowerUpKind> = ["speed", "big", "small", "multiball", "shield"];

/**
 * A power-up appears on the court every few seconds and stays a while. The main ball collects it
 * for the side that last hit it; multiball sends the bonus ball out, any other kind lasts 3 hits.
 */
export const powerups: System = (world, dt) => {
  const match = world.first(Match);
  if (match.paused) {
    return;
  }
  const p = world.first(PowerUp);
  if (!p.active) {
    match.spawnTimer -= dt;
    if (match.spawnTimer <= 0) {
      spawn(world, p);
    }
    return;
  }
  p.age += dt;
  const ball = mainBall(world);
  const side = ball.hitter;
  if (side && world.overlaps("ball", "powerup").some(({ a }) => a.owner(Ball) === ball)) {
    const pickup: MatchEvent = { type: "pickup", side, kind: p.kind };
    world.emit(pickup);
    apply(world, match, side, p.kind);
    clear(world, match, p);
  } else if (p.age >= POWERUP.lifetime) {
    clear(world, match, p);
  }
};

function spawn(world: World, p: PowerUp): void {
  const kinds = bonusBall(world).active ? KINDS.filter((k) => k !== "multiball") : KINDS;
  p.kind = kinds[Math.floor(world.random() * kinds.length)] ?? "speed";
  p.x = FIELD.width * (0.3 + 0.4 * world.random());
  p.y = 60 + (FIELD.height - 120) * world.random();
  p.age = 0;
  p.active = true;
}

function clear(world: World, match: Match, p: PowerUp): void {
  p.active = false;
  match.spawnTimer = POWERUP.minGap + world.random() * (POWERUP.maxGap - POWERUP.minGap);
}

function apply(world: World, match: Match, side: Side, kind: PowerUpKind): void {
  if (kind === "multiball") {
    const angle = (world.random() * 2 - 1) * MAX_SERVE_ANGLE;
    const dir = side === "left" ? 1 : -1; // toward the opponent
    const bonus = bonusBall(world);
    bonus.reset();
    bonus.active = true;
    bonus.vx = dir * Math.cos(angle);
    bonus.vy = Math.sin(angle);
    bonus.hitter = side;
    bonus.owner = side;
  } else {
    match.effects[side][kind] = POWERUP.hits;
  }
}
