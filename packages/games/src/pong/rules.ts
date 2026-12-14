export type Side = "left" | "right";

export const FIELD = { width: 800, height: 450 };
// maxSpeed in units/s; smoothing is the time constant (s) of the paddle easing toward its target,
// which filters tilt-sensor noise and the ~30/s input steps.
export const PADDLE = { width: 12, height: 80, inset: 24, maxSpeed: 1200, smoothing: 0.06 };
export const BALL = { size: 12 };
export const WIN_SCORE = 3;
export const SERVE_DELAY = 1; // s
export const BASE_SPEED = 300; // units/s
export const SPEED_UP_PER_SECOND = 20; // units/s per s since serve
export const MAX_SPEED = 900;

const MAX_SERVE_ANGLE = Math.PI / 6; // 30°
const MAX_BOUNCE_ANGLE = Math.PI / 4; // 45°
const MAX_STEP = 1 / 120; // s; substep so a fast ball cannot skip a paddle
const BALL_HALF = BALL.size / 2;
const PADDLE_HALF = PADDLE.height / 2;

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
  ball = { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0 };
  paddleY: Record<Side, number> = { left: FIELD.height / 2, right: FIELD.height / 2 };

  private target: Record<Side, number> = { left: FIELD.height / 2, right: FIELD.height / 2 };
  private serveTimer = SERVE_DELAY;
  private sinceServe = 0;

  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  setTilt(side: Side, tilt: number): void {
    this.target[side] = tiltToPaddleY(tilt);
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
    const b = this.ball;
    const speed = ballSpeed(this.sinceServe);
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

    this.bounceOffPaddle("left");
    this.bounceOffPaddle("right");

    if (b.x + BALL_HALF < 0) {
      this.point("right");
    } else if (b.x - BALL_HALF > FIELD.width) {
      this.point("left");
    }
  }

  private serve(): void {
    const dir = this.random() < 0.5 ? -1 : 1;
    const angle = (this.random() * 2 - 1) * MAX_SERVE_ANGLE;
    this.ball.vx = dir * Math.cos(angle) * BASE_SPEED;
    this.ball.vy = Math.sin(angle) * BASE_SPEED;
    this.sinceServe = 0;
  }

  private bounceOffPaddle(side: Side): void {
    const b = this.ball;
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
    if (!reached || !notPast || Math.abs(offset) > PADDLE_HALF + BALL_HALF) {
      return;
    }

    const speed = Math.hypot(b.vx, b.vy);
    const angle = Math.max(-1, Math.min(1, offset / PADDLE_HALF)) * MAX_BOUNCE_ANGLE;
    b.vx = dir * Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.x = inner + dir * BALL_HALF;
  }

  private point(side: Side): void {
    this.score[side]++;
    this.ball = { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0 };
    this.serveTimer = SERVE_DELAY;
  }
}
