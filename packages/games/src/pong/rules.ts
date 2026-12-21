import type { Effects, PowerUpKind } from "./powerups.ts";
import { POWERUP, spendHit } from "./powerups.ts";

export type Side = "left" | "right";

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hitter: Side | null; // side whose paddle last touched it; null after a serve
  boosted: boolean; // left a paddle under the speed power-up
}

export type MatchEvent =
  | { type: "hit"; side: Side; x: number; y: number }
  | { type: "point"; side: Side }
  | { type: "pickup"; side: Side; kind: PowerUpKind }
  | { type: "shieldSave"; side: Side; x: number; y: number };

export interface CourtPowerUp {
  kind: PowerUpKind;
  x: number;
  y: number;
  age: number; // s since it appeared
}

export interface BonusBall extends Ball {
  owner: Side; // picked up multiball; scores when this ball passes the opponent
  hits: number; // paddle hits so far; the ball goes away after POWERUP.hits
}

const KINDS: Array<PowerUpKind> = ["speed", "big", "small", "multiball", "shield"];

export const FIELD = { width: 800, height: 450 };
// maxSpeed in units/s; smoothing is the time constant (s) of the paddle easing toward its target,
// which filters tilt-sensor noise and the ~30/s input steps.
export const PADDLE = { width: 12, height: 80, inset: 24, maxSpeed: 1200, smoothing: 0.06 };
export const BALL = { size: 12 };
// Shield power-up: a bar on the owner's goal line, a quarter of the court tall, centred.
// x is the bar's centre per side.
export const SHIELD = {
  width: 6,
  height: FIELD.height / 4,
  x: { left: 6, right: FIELD.width - 6 } as Record<"left" | "right", number>,
};
export const WIN_SCORE = 5;
export const SERVE_DELAY = 1; // s
export const BASE_SPEED = 300; // units/s
export const SPEED_UP_PER_SECOND = 20; // units/s per s since serve
export const MAX_SPEED = 900;

const MAX_SERVE_ANGLE = Math.PI / 6; // 30°
const MAX_BOUNCE_ANGLE = Math.PI / 4; // 45°
const MAX_STEP = 1 / 120; // s; substep so a fast ball cannot skip a paddle
const BALL_HALF = BALL.size / 2;
const PADDLE_HALF = PADDLE.height / 2;
const other = (side: Side): Side => (side === "left" ? "right" : "left");
const centreBall = (): Ball => ({
  x: FIELD.width / 2,
  y: FIELD.height / 2,
  vx: 0,
  vy: 0,
  hitter: null,
  boosted: false,
});

export function ballSpeed(secondsSinceServe: number): number {
  return Math.min(BASE_SPEED + SPEED_UP_PER_SECOND * secondsSinceServe, MAX_SPEED);
}

export function tiltToPaddleY(tilt: number): number {
  const t = Math.max(-1, Math.min(1, tilt));
  const min = PADDLE_HALF;
  const max = FIELD.height - PADDLE_HALF;
  return min + ((t + 1) / 2) * (max - min);
}

// A paddle's height with its own big and the opponent's small effect.
export function paddleHeight(effects: Record<Side, Effects>, side: Side): number {
  const big = effects[side].big !== undefined ? POWERUP.bigFactor : 1;
  const small = effects[other(side)].small !== undefined ? POWERUP.smallFactor : 1;
  return PADDLE.height * big * small;
}

// World units per field unit; the field's centre is the world origin, field y runs along world z.
export const S = 0.01;
export const toWorldX = (x: number) => (x - FIELD.width / 2) * S;
export const toWorldZ = (y: number) => (y - FIELD.height / 2) * S;
export const fromWorldX = (x: number) => x / S + FIELD.width / 2;
export const fromWorldZ = (z: number) => z / S + FIELD.height / 2;

export class PongMatch {
  score: Record<Side, number> = { left: 0, right: 0 };
  ball: Ball = centreBall();
  paddleY: Record<Side, number> = { left: FIELD.height / 2, right: FIELD.height / 2 };
  effects: Record<Side, Effects> = { left: {}, right: {} };
  powerUp: CourtPowerUp | null = null;
  bonus: BonusBall | null = null;

  private target: Record<Side, number> = { left: FIELD.height / 2, right: FIELD.height / 2 };
  private serveTimer = SERVE_DELAY;
  private sinceServe = 0;
  private spawnTimer = POWERUP.firstDelay; // s until the next power-up appears (ticks during play)

  private events: Array<MatchEvent> = [];
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  setTilt(side: Side, tilt: number): void {
    this.target[side] = tiltToPaddleY(tilt);
  }

  paddleHeight(side: Side): number {
    const big = this.effects[side].big !== undefined ? POWERUP.bigFactor : 1;
    const small = this.effects[other(side)].small !== undefined ? POWERUP.smallFactor : 1;
    return PADDLE.height * big * small;
  }

  // Returns the events since the last call and forgets them.
  takeEvents(): Array<MatchEvent> {
    const events = this.events;
    this.events = [];
    return events;
  }

  get winner(): Side | null {
    if (this.score.left >= WIN_SCORE) {
      return "left";
    }
    if (this.score.right >= WIN_SCORE) {
      return "right";
    }
    return null;
  }

  update(dt: number): void {
    const steps = Math.ceil(dt / MAX_STEP);
    for (let i = 0; i < steps; i++) {
      this.step(dt / steps);
    }
  }

  private step(dt: number): void {
    if (this.winner) {
      return;
    }

    const follow = 1 - Math.exp(-dt / PADDLE.smoothing);
    for (const side of ["left", "right"] as const) {
      const step = PADDLE.maxSpeed * dt;
      const delta = (this.target[side] - this.paddleY[side]) * follow;
      this.paddleY[side] += Math.max(-step, Math.min(step, delta));
      const half = this.paddleHeight(side) / 2;
      this.paddleY[side] = Math.max(half, Math.min(FIELD.height - half, this.paddleY[side]));
    }

    if (this.serveTimer > 0) {
      this.serveTimer -= dt;
      if (this.serveTimer > 0) {
        return;
      }
      dt = -this.serveTimer;
      this.serve();
    }

    this.sinceServe += dt;
    const speed = ballSpeed(this.sinceServe);
    this.moveBall(this.ball, speed, dt);
    this.bounceOffPaddle(this.ball, "left");
    this.bounceOffPaddle(this.ball, "right");
    this.bounceOffShields(this.ball);

    const bonus = this.bonus;
    if (bonus) {
      this.moveBall(bonus, speed * POWERUP.bonusFactor, dt);
      for (const side of ["left", "right"] as const) {
        if (this.bounceOffPaddle(bonus, side) && ++bonus.hits >= POWERUP.hits) {
          this.bonus = null;
        }
      }
      this.bounceOffShields(bonus);
    }

    this.updatePowerUp(dt);

    // At most one point per step: point() resets both balls.
    const out = this.outSide(this.ball);
    if (out) {
      this.point(other(out));
      return;
    }
    const bonusOut = this.bonus && this.outSide(this.bonus);
    if (this.bonus && bonusOut) {
      if (bonusOut === this.bonus.owner) {
        this.bonus = null;
      } else {
        this.point(this.bonus.owner);
      }
    }
  }

  // Moves a ball at the given base speed (boosted if it carries the speed power-up) and bounces it off the walls.
  private moveBall(b: Ball, baseSpeed: number, dt: number): void {
    const speed = baseSpeed * (b.boosted ? POWERUP.speedFactor : 1);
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

  // The side whose edge the ball has fully passed, if any.
  private outSide(b: Ball): Side | null {
    if (b.x + BALL_HALF < 0) {
      return "left";
    }
    if (b.x - BALL_HALF > FIELD.width) {
      return "right";
    }
    return null;
  }

  private updatePowerUp(dt: number): void {
    const p = this.powerUp;
    if (!p) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnPowerUp();
      }
      return;
    }
    p.age += dt;
    const b = this.ball;
    if (b.hitter && Math.hypot(b.x - p.x, b.y - p.y) < POWERUP.radius + BALL_HALF) {
      this.events.push({ type: "pickup", side: b.hitter, kind: p.kind });
      this.apply(b.hitter, p.kind);
      this.clearPowerUp();
    } else if (p.age >= POWERUP.lifetime) {
      this.clearPowerUp();
    }
  }

  private spawnPowerUp(): void {
    const kinds = this.bonus ? KINDS.filter((k) => k !== "multiball") : KINDS;
    const kind = kinds[Math.floor(this.random() * kinds.length)] ?? "speed";
    const x = FIELD.width * (0.3 + 0.4 * this.random());
    const y = 60 + (FIELD.height - 120) * this.random();
    this.powerUp = { kind, x, y, age: 0 };
  }

  private clearPowerUp(): void {
    this.powerUp = null;
    this.spawnTimer = POWERUP.minGap + this.random() * (POWERUP.maxGap - POWERUP.minGap);
  }

  private apply(side: Side, kind: PowerUpKind): void {
    if (kind === "multiball") {
      const angle = (this.random() * 2 - 1) * MAX_SERVE_ANGLE;
      const dir = side === "left" ? 1 : -1; // toward the opponent
      this.bonus = {
        ...centreBall(),
        vx: dir * Math.cos(angle),
        vy: Math.sin(angle),
        hitter: side,
        owner: side,
        hits: 0,
      };
    } else {
      this.effects[side][kind] = POWERUP.hits;
    }
  }

  private serve(): void {
    const dir = this.random() < 0.5 ? -1 : 1;
    const angle = (this.random() * 2 - 1) * MAX_SERVE_ANGLE;
    this.ball.vx = dir * Math.cos(angle) * BASE_SPEED;
    this.ball.vy = Math.sin(angle) * BASE_SPEED;
    this.sinceServe = 0;
  }

  // Returns whether the paddle hit the ball.
  private bounceOffPaddle(b: Ball, side: Side): boolean {
    const dir = side === "left" ? 1 : -1; // direction the ball leaves the paddle
    if (Math.sign(b.vx) === dir) {
      return false;
    } // already moving away
    const inner =
      side === "left" ? PADDLE.inset + PADDLE.width : FIELD.width - PADDLE.inset - PADDLE.width;
    const outer = side === "left" ? PADDLE.inset : FIELD.width - PADDLE.inset;
    const front = b.x - dir * BALL_HALF; // ball edge facing the paddle
    const reached = side === "left" ? front <= inner : front >= inner;
    const notPast = side === "left" ? b.x + BALL_HALF >= outer : b.x - BALL_HALF <= outer;
    const offset = b.y - this.paddleY[side];
    const half = this.paddleHeight(side) / 2;
    if (!reached || !notPast || Math.abs(offset) > half + BALL_HALF) {
      return false;
    }

    const speed = Math.hypot(b.vx, b.vy);
    const angle = Math.max(-1, Math.min(1, offset / half)) * MAX_BOUNCE_ANGLE;
    b.vx = dir * Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.x = inner + dir * BALL_HALF;
    b.hitter = side;
    this.events.push({ type: "hit", side, x: b.x, y: b.y });
    this.countHit(b, side);
    return true;
  }

  // A shield sends the ball back once, then breaks. The ball keeps its hitter.
  private bounceOffShields(b: Ball): void {
    for (const side of ["left", "right"] as const) {
      if (this.effects[side].shield === undefined) {
        continue;
      }
      const dir = side === "left" ? 1 : -1; // direction the ball leaves the shield
      if (Math.sign(b.vx) === dir) {
        continue;
      }
      const inner = SHIELD.x[side] + (dir * SHIELD.width) / 2;
      const outer = SHIELD.x[side] - (dir * SHIELD.width) / 2;
      const front = b.x - dir * BALL_HALF;
      const reached = side === "left" ? front <= inner : front >= inner;
      const notPast = side === "left" ? b.x + BALL_HALF >= outer : b.x - BALL_HALF <= outer;
      if (
        !reached ||
        !notPast ||
        Math.abs(b.y - FIELD.height / 2) > SHIELD.height / 2 + BALL_HALF
      ) {
        continue;
      }
      b.vx = -b.vx;
      b.x = inner + dir * BALL_HALF;
      delete this.effects[side].shield;
      this.events.push({ type: "shieldSave", side, x: b.x, y: b.y });
    }
  }

  // A paddle hit uses up the hitter's own effects and the opponent's small paddle.
  private countHit(b: Ball, side: Side): void {
    b.boosted = spendHit(this.effects[side], "speed");
    spendHit(this.effects[side], "big");
    spendHit(this.effects[side], "shield");
    spendHit(this.effects[other(side)], "small");
  }

  private point(side: Side): void {
    this.score[side]++;
    this.events.push({ type: "point", side });
    this.ball = centreBall();
    this.bonus = null;
    this.effects = { left: {}, right: {} }; // every point starts fresh
    this.serveTimer = SERVE_DELAY;
    this.powerUp = null;
    this.spawnTimer = POWERUP.firstDelay;
  }
}
