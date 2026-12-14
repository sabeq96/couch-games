import { describe, expect, it } from "vite-plus/test";
import {
  BALL,
  BASE_SPEED,
  FIELD,
  MAX_SPEED,
  PADDLE,
  PongMatch,
  SERVE_DELAY,
  SPEED_UP_PER_SECOND,
  ballSpeed,
  tiltToPaddleY,
} from "./rules.ts";

const BALL_HALF = BALL.size / 2;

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
    m.ball = { x: 400, y: 5, vx: 0, vy: -300 };
    m.update(0.05);
    expect(m.ball.vy).toBeGreaterThan(0);
  });
  it("reflects off a paddle", () => {
    const m = new PongMatch();
    m.update(SERVE_DELAY);
    m.paddleY.left = 225;
    m.ball = { x: PADDLE.inset + PADDLE.width + BALL_HALF + 1, y: 225, vx: -300, vy: 0 };
    m.update(0.02);
    expect(m.ball.vx).toBeGreaterThan(0);
  });
  it("scores for right when ball leaves left edge, then re-serves from centre at base speed", () => {
    const m = new PongMatch();
    m.update(SERVE_DELAY + 0.001); // substep rounding: make sure the serve happened
    m.paddleY.left = 30; // out of the way
    m.ball = { x: 2, y: 400, vx: -300, vy: 0 };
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
    m.ball = { x: 45, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0 };
    m.paddleY.left = FIELD.height / 2;
    m.update(1 / 30);
    expect(m.ball.vx).toBeGreaterThan(0);
    expect(m.score.right).toBe(0);
  });
  it("declares a winner at 3 and stops updating", () => {
    const m = new PongMatch();
    m.score = { left: 3, right: 1 };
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
