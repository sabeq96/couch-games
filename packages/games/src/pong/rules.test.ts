import { describe, expect, it } from "vite-plus/test";
import {
  BALL,
  BASE_SPEED,
  FIELD,
  MAX_SPEED,
  PADDLE,
  PongMatch,
  SERVE_DELAY,
  SMASH,
  SPIN,
  WIN_SCORE,
  SPEED_UP_PER_SECOND,
  ballSpeed,
  tiltToPaddleY,
} from "./rules.ts";
import type { Ball } from "./rules.ts";

const BALL_HALF = BALL.size / 2;

function ball(b: { x: number; y: number; vx: number; vy: number } & Partial<Ball>): Ball {
  return { hitter: null, curve: 0, smash: 0, ...b };
}

function served(): PongMatch {
  const m = new PongMatch(() => 0.5);
  m.update(SERVE_DELAY + 0.001);
  return m;
}

const speedOf = (b: Ball) => Math.hypot(b.vx, b.vy);

// Sends the ball into a paddle at the field's middle height and lets it bounce.
function hit(m: PongMatch, side: "left" | "right"): void {
  m.paddleY[side] = FIELD.height / 2;
  const x =
    side === "left"
      ? PADDLE.inset + PADDLE.width + BALL_HALF + 1
      : FIELD.width - PADDLE.inset - PADDLE.width - BALL_HALF - 1;
  m.ball = ball({ x, y: FIELD.height / 2, vx: side === "left" ? -300 : 300, vy: 0 });
  m.update(0.02);
}

describe("ballSpeed", () => {
  it("starts at base and grows with time", () => {
    expect(ballSpeed(0)).toBe(BASE_SPEED);
    expect(ballSpeed(5)).toBe(BASE_SPEED + 5 * SPEED_UP_PER_SECOND);
  });
  it("caps at MAX_SPEED", () => expect(ballSpeed(1000)).toBe(MAX_SPEED));
});

describe("tiltToPaddleY", () => {
  it("maps -1/0/1 to top/middle/bottom and clamps", () => {
    expect(tiltToPaddleY(0)).toBe(FIELD.height / 2);
    expect(tiltToPaddleY(-1)).toBe(PADDLE.height / 2);
    expect(tiltToPaddleY(1)).toBe(FIELD.height - PADDLE.height / 2);
    expect(tiltToPaddleY(5)).toBe(tiltToPaddleY(1));
  });
});

describe("PongMatch", () => {
  it("waits SERVE_DELAY before moving the ball", () => {
    const m = new PongMatch(() => 0);
    m.update(SERVE_DELAY / 2);
    expect(m.ball).toMatchObject({ x: FIELD.width / 2, y: FIELD.height / 2 });
    m.update(SERVE_DELAY);
    expect(m.ball.x).not.toBe(FIELD.width / 2);
  });
  it("bounces off the top wall", () => {
    const m = new PongMatch();
    m.update(SERVE_DELAY);
    m.ball = ball({ x: 400, y: 5, vx: 0, vy: -300 });
    m.update(0.05);
    expect(m.ball.vy).toBeGreaterThan(0);
  });
  it("reflects off a paddle", () => {
    const m = new PongMatch();
    m.update(SERVE_DELAY);
    m.paddleY.left = 225;
    m.ball = ball({ x: PADDLE.inset + PADDLE.width + BALL_HALF + 1, y: 225, vx: -300, vy: 0 });
    m.update(0.02);
    expect(m.ball.vx).toBeGreaterThan(0);
  });
  it("scores for right when ball leaves left edge, then re-serves from centre at base speed", () => {
    const m = new PongMatch();
    m.update(SERVE_DELAY + 0.001); // substep rounding: make sure the serve happened
    m.paddleY.left = 30; // out of the way
    m.ball = ball({ x: 2, y: 400, vx: -300, vy: 0 });
    m.update(0.05);
    expect(m.score).toEqual({ left: 0, right: 1 });
    expect(m.ball).toMatchObject({ x: FIELD.width / 2, y: FIELD.height / 2 });
    m.update(SERVE_DELAY + 0.001);
    expect(Math.hypot(m.ball.vx, m.ball.vy)).toBeCloseTo(BASE_SPEED, 0);
  });
  it("ball speeds up over time during a rally", () => {
    const m = new PongMatch();
    m.update(SERVE_DELAY);
    for (let i = 0; i < 50; i++) {
      m.paddleY.left = m.ball.y;
      m.paddleY.right = m.ball.y;
      m.update(0.02);
    } // paddles track the ball: rally never ends
    expect(Math.hypot(m.ball.vx, m.ball.vy)).toBeCloseTo(ballSpeed(1), 0);
  });
  it("does not tunnel through a paddle at a low frame rate", () => {
    const m = new PongMatch(() => 0);
    m.update(SERVE_DELAY);
    for (let i = 0; i < 1500; i++) {
      m.paddleY.left = m.ball.y;
      m.paddleY.right = m.ball.y;
      m.update(0.02);
    } // rally until the ball is at MAX_SPEED
    expect(Math.hypot(m.ball.vx, m.ball.vy)).toBeCloseTo(MAX_SPEED, 0);
    m.ball = ball({ x: 45, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0 });
    m.paddleY.left = FIELD.height / 2;
    m.update(1 / 30);
    expect(m.ball.vx).toBeGreaterThan(0);
    expect(m.score.right).toBe(0);
  });
  it("is first to 5", () => {
    const m = new PongMatch();
    expect(WIN_SCORE).toBe(5);
    m.score = { left: 4, right: 4 };
    expect(m.winner).toBeNull();
  });
  it("declares a winner at 5 and stops updating", () => {
    const m = new PongMatch();
    m.score = { left: 5, right: 1 };
    expect(m.winner).toBe("left");
    const before = { ...m.ball };
    m.update(1);
    expect(m.ball).toEqual(before);
  });
  it("setTilt eases paddle toward target, limited by maxSpeed", () => {
    const m = new PongMatch();
    m.setTilt("left", 1);
    m.update(0.01);
    expect(m.paddleY.left).toBeCloseTo(FIELD.height / 2 + PADDLE.maxSpeed * 0.01);
    m.update(1);
    expect(m.paddleY.left).toBeCloseTo(tiltToPaddleY(1));
  });
  it("smooths small tilt changes instead of jumping to them", () => {
    const m = new PongMatch();
    m.setTilt("left", 0.1);
    m.update(1 / 60);
    const target = tiltToPaddleY(0.1);
    expect(m.paddleY.left).toBeGreaterThan(FIELD.height / 2);
    expect(m.paddleY.left).toBeLessThan(target - (target - FIELD.height / 2) / 2);
  });
});

describe("steering", () => {
  it("mirrors the right player's tilt so right is right in their own view", () => {
    const m = new PongMatch();
    m.setTilt("left", 1);
    m.setTilt("right", 1);
    m.update(1);
    expect(m.paddleY.left).toBeCloseTo(tiltToPaddleY(1));
    expect(m.paddleY.right).toBeCloseTo(tiltToPaddleY(-1));
  });
});

describe("events", () => {
  it("paddle hit sets hitter and emits hit once", () => {
    const m = served();
    m.takeEvents();
    hit(m, "left");
    expect(m.ball.hitter).toBe("left");
    expect(m.takeEvents()).toContainEqual(
      expect.objectContaining({ type: "hit", side: "left", smash: 0 }),
    );
    expect(m.takeEvents()).toEqual([]);
  });
  it("a point resets the ball and the smash", () => {
    const m = served();
    m.smash("left");
    m.paddleY.left = 30;
    m.ball = ball({ x: 2, y: 400, vx: -300, vy: 0, curve: 100, smash: 2 });
    m.update(0.05);
    expect(m.takeEvents()).toContainEqual({ type: "point", side: "right" });
    expect(m.ball).toMatchObject({ hitter: null, curve: 0, smash: 0 });
    expect(m.armed("left")).toBe(0);
  });
});

// Hits the ball with the left paddle while it moves toward `tilt`.
function movingHit(m: PongMatch, tilt: number): void {
  m.setTilt("left", tilt);
  hit(m, "left");
}

describe("spin", () => {
  it("curves the ball the way the paddle is moving", () => {
    for (const tilt of [1, -1]) {
      const m = served();
      movingHit(m, tilt);
      const vy = m.ball.vy;
      m.update(0.2);
      expect(Math.sign(m.ball.curve)).toBe(tilt);
      expect((m.ball.vy - vy) * tilt).toBeGreaterThan(0);
    }
  });
  it("a still paddle gives none", () => {
    const m = served();
    hit(m, "left");
    expect(m.ball.curve).toBe(0);
  });
  it("a paddle pressed against the wall gives none", () => {
    const m = served();
    m.setTilt("left", 1);
    m.update(1);
    m.paddleY.right = 225;
    const y = tiltToPaddleY(1);
    m.ball = ball({ x: PADDLE.inset + PADDLE.width + BALL_HALF + 1, y, vx: -300, vy: 0 });
    m.update(0.02);
    expect(m.ball.curve).toBe(0);
  });
  it("is capped", () => {
    const m = served();
    movingHit(m, 1);
    expect(Math.abs(m.ball.curve)).toBeLessThanOrEqual(SPIN.max);
  });
  it("a wall bounce mirrors and weakens it", () => {
    const m = served();
    m.ball = ball({ x: 400, y: 7, vx: 100, vy: -300, curve: -200 });
    m.update(0.02);
    expect(m.ball.curve).toBeCloseTo(200 * SPIN.wallKeep);
  });
  it("never turns the ball so sideways that it stops travelling", () => {
    const m = served();
    m.ball = ball({ x: 300, y: 100, vx: 300, vy: 0, curve: SPIN.max });
    m.update(0.5);
    expect(m.ball.vx).toBeGreaterThanOrEqual(speedOf(m.ball) * Math.cos(SPIN.maxAngle) - 1e-6);
  });
});

// Taps `wait` s before the ball reaches the left paddle; returns the hit's smash level.
function tapThenHit(m: PongMatch, wait: number) {
  m.smash("left");
  m.ball = ball({ x: FIELD.width / 2, y: 225, vx: 0, vy: 0.001 });
  m.update(wait);
  m.takeEvents();
  hit(m, "left");
  const event = m.takeEvents().find((e) => e.type === "hit");
  return event?.type === "hit" ? event.smash : undefined;
}

describe("smash", () => {
  it("is perfect for a tap right before contact, else a plain smash", () => {
    expect(tapThenHit(served(), 0.01)).toBe(2);
    expect(tapThenHit(served(), 0.15)).toBe(1);
    expect(tapThenHit(served(), 0.3)).toBe(0);
  });
  it("speeds the ball up by level until the next paddle hit", () => {
    for (const [wait, level] of [
      [0.01, 2],
      [0.15, 1],
    ] as const) {
      const m = served();
      tapThenHit(m, wait);
      expect(m.armed("left")).toBe(0);
      m.update(0.1);
      expect(speedOf(m.ball)).toBeCloseTo(ballSpeed(wait + 0.14) * SMASH.factor[level], -1);
      hit(m, "right");
      expect(m.ball.smash).toBe(0);
    }
  });
  it("shows what a hit right now would be", () => {
    const m = new PongMatch();
    m.smash("left");
    expect(m.armed("left")).toBe(2);
    m.update(SMASH.perfect + 0.02);
    expect(m.armed("left")).toBe(1);
  });
  it("expires if no hit comes in time", () => {
    const m = new PongMatch();
    m.smash("left");
    m.update(SMASH.window + 0.01);
    expect(m.armed("left")).toBe(0);
  });
  it("counts one tap per cooldown, however often it is pressed", () => {
    const m = new PongMatch();
    m.smash("left");
    for (let i = 0; i < 9; i++) {
      m.update(0.1);
      m.smash("left");
    }
    expect(m.armed("left")).toBe(0);
    m.update(0.11);
    m.smash("left");
    expect(m.armed("left")).toBe(2);
  });
  it("a smashed ball at MAX_SPEED does not tunnel at 30 fps", () => {
    const m = new PongMatch(() => 0);
    m.update(SERVE_DELAY);
    for (let i = 0; i < 1500; i++) {
      m.paddleY.left = m.ball.y;
      m.paddleY.right = m.ball.y;
      m.update(0.02);
    } // rally until the ball is at MAX_SPEED
    m.ball = ball({ x: 60, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0, smash: 2 });
    m.paddleY.left = FIELD.height / 2;
    m.update(1 / 30);
    expect(m.ball.vx).toBeGreaterThan(0);
    expect(m.score.right).toBe(0);
  });
});
