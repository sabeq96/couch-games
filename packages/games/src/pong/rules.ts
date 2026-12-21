export type Side = "left" | "right";

/** 0 no smash, 1 smash, 2 perfect smash. */
export type SmashLevel = 0 | 1 | 2;

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hitter: Side | null; // side whose paddle last touched it; null after a serve
  curve: number; // spin: acceleration along y, units/s²
  smash: SmashLevel; // how it left the last paddle
}

export type MatchEvent =
  | { type: "hit"; side: Side; x: number; y: number; smash: SmashLevel }
  | { type: "point"; side: Side };

export const FIELD = { width: 800, height: 450 };
// maxSpeed in units/s; smoothing is the time constant (s) of the paddle easing toward its target,
// which filters tilt-sensor noise and the ~30/s input steps.
export const PADDLE = { width: 12, height: 80, inset: 24, maxSpeed: 1200, smoothing: 0.06 };
export const BALL = { size: 12 };
export const WIN_SCORE = 5;
export const SERVE_DELAY = 1; // s
export const BASE_SPEED = 300; // units/s
export const SPEED_UP_PER_SECOND = 20; // units/s per s since serve
export const MAX_SPEED = 900;
// A tap arms the paddle for `window` s, perfect if contact comes within the first `perfect` s.
// The next tap counts after `cooldown` s. `factor` is the ball speed per smash level.
export const SMASH = { window: 0.25, perfect: 0.1, cooldown: 1, factor: [1, 1.35, 1.7] };
export const SPIN = {
  perSpeed: 0.8, // curve per unit/s of paddle speed at contact
  max: 600,
  still: 60, // paddle speeds below this are sensor noise: no spin
  wallKeep: 0.5, // share of the curve left after a wall bounce
  maxAngle: Math.PI / 3, // the curve never turns a ball further from straight across
};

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
  curve: 0,
  smash: 0,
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

export class PongMatch {
  score: Record<Side, number> = { left: 0, right: 0 };
  ball: Ball = centreBall();
  paddleY: Record<Side, number> = { left: FIELD.height / 2, right: FIELD.height / 2 };
  private target: Record<Side, number> = { left: FIELD.height / 2, right: FIELD.height / 2 };
  private serveTimer = SERVE_DELAY;
  private sinceServe = 0;
  private paddleVy: Record<Side, number> = { left: 0, right: 0 }; // units/s
  private armedFor: Record<Side, number> = { left: 0, right: 0 }; // s a smash tap still counts
  private cooldown: Record<Side, number> = { left: 0, right: 0 }; // s until the next tap counts

  private events: Array<MatchEvent> = [];
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  // The right player faces the other way, so their tilt is mirrored.
  setTilt(side: Side, tilt: number): void {
    this.target[side] = tiltToPaddleY(side === "right" ? -tilt : tilt);
  }

  smash(side: Side): void {
    if (this.cooldown[side] > 0) {
      return;
    }
    this.armedFor[side] = SMASH.window;
    this.cooldown[side] = SMASH.cooldown;
  }

  /** The smash a hit right now would be. */
  armed(side: Side): SmashLevel {
    const left = this.armedFor[side];
    if (left <= 0) {
      return 0;
    }
    return SMASH.window - left <= SMASH.perfect ? 2 : 1;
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
      const before = this.paddleY[side];
      const moved = before + Math.max(-step, Math.min(step, delta));
      this.paddleY[side] = Math.max(PADDLE_HALF, Math.min(FIELD.height - PADDLE_HALF, moved));
      this.paddleVy[side] = (this.paddleY[side] - before) / dt;
      this.armedFor[side] = Math.max(0, this.armedFor[side] - dt);
      this.cooldown[side] = Math.max(0, this.cooldown[side] - dt);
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

    const out = this.outSide(this.ball);
    if (out) {
      this.point(other(out));
    }
  }

  // Moves a ball at the given base speed (faster if smashed), curving it, and bounces it off the walls.
  private moveBall(b: Ball, baseSpeed: number, dt: number): void {
    const speed = baseSpeed * SMASH.factor[b.smash];
    b.vy += b.curve * dt;
    const len = Math.hypot(b.vx, b.vy);
    b.vx = (b.vx / len) * speed;
    b.vy = (b.vy / len) * speed;
    const maxVy = speed * Math.sin(SPIN.maxAngle);
    if (b.curve !== 0 && Math.abs(b.vy) > maxVy) {
      b.vy = Math.sign(b.vy) * maxVy;
      b.vx = Math.sign(b.vx) * speed * Math.cos(SPIN.maxAngle);
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const top = b.y < BALL_HALF;
    if (top || b.y > FIELD.height - BALL_HALF) {
      b.y = top ? BALL_HALF : FIELD.height - BALL_HALF;
      b.vy = top ? Math.abs(b.vy) : -Math.abs(b.vy);
      b.curve *= -SPIN.wallKeep;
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

  private serve(): void {
    const dir = this.random() < 0.5 ? -1 : 1;
    const angle = (this.random() * 2 - 1) * MAX_SERVE_ANGLE;
    this.ball.vx = dir * Math.cos(angle) * BASE_SPEED;
    this.ball.vy = Math.sin(angle) * BASE_SPEED;
    this.sinceServe = 0;
  }

  private bounceOffPaddle(b: Ball, side: Side): void {
    const dir = side === "left" ? 1 : -1; // direction the ball leaves the paddle
    if (Math.sign(b.vx) === dir) {
      return;
    } // already moving away
    const inner =
      side === "left" ? PADDLE.inset + PADDLE.width : FIELD.width - PADDLE.inset - PADDLE.width;
    const outer = side === "left" ? PADDLE.inset : FIELD.width - PADDLE.inset;
    const front = b.x - dir * BALL_HALF; // ball edge facing the paddle
    const reached = side === "left" ? front <= inner : front >= inner;
    const notPast = side === "left" ? b.x + BALL_HALF >= outer : b.x - BALL_HALF <= outer;
    const offset = b.y - this.paddleY[side];
    const half = PADDLE_HALF;
    if (!reached || !notPast || Math.abs(offset) > half + BALL_HALF) {
      return;
    }

    const speed = Math.hypot(b.vx, b.vy);
    const angle = Math.max(-1, Math.min(1, offset / half)) * MAX_BOUNCE_ANGLE;
    b.vx = dir * Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.x = inner + dir * BALL_HALF;
    b.hitter = side;
    const vy = this.paddleVy[side];
    const curve = Math.abs(vy) < SPIN.still ? 0 : vy * SPIN.perSpeed;
    b.curve = Math.max(-SPIN.max, Math.min(SPIN.max, curve));
    b.smash = this.armed(side);
    this.armedFor[side] = 0;
    this.events.push({ type: "hit", side, x: b.x, y: b.y, smash: b.smash });
  }

  private point(side: Side): void {
    this.score[side]++;
    this.events.push({ type: "point", side });
    this.ball = centreBall();
    this.armedFor = { left: 0, right: 0 };
    this.cooldown = { left: 0, right: 0 };
    this.serveTimer = SERVE_DELAY;
  }
}
