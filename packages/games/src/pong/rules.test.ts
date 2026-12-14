import { describe, expect, it } from "vite-plus/test";
import {
  BALL,
  BASE_SPEED,
  FIELD,
  MAX_SPEED,
  PADDLE,
  PongMatch,
  SHIELD,
  SERVE_DELAY,
  WIN_SCORE,
  SPEED_UP_PER_SECOND,
  ballSpeed,
  tiltToPaddleY,
} from "./rules.ts";
import type { Ball, BonusBall } from "./rules.ts";
import { POWERUP } from "./powerups.ts";

const BALL_HALF = BALL.size / 2;

function ball(b: { x: number; y: number; vx: number; vy: number } & Partial<Ball>): Ball {
  return { hitter: null, boosted: false, ...b };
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

describe("ball ownership and events", () => {
  it("paddle hit sets hitter and emits hit once", () => {
    const m = served();
    m.takeEvents();
    hit(m, "left");
    expect(m.ball.hitter).toBe("left");
    expect(m.takeEvents()).toContainEqual(expect.objectContaining({ type: "hit", side: "left" }));
    expect(m.takeEvents()).toEqual([]);
  });
  it("point emits event, resets ownership and wipes all effects", () => {
    const m = served();
    m.effects.left = { big: 2 };
    m.effects.right = { shield: 3, speed: 1 };
    m.paddleY.left = 30;
    m.ball = ball({ x: 2, y: 400, vx: -300, vy: 0, hitter: "left", boosted: true });
    m.update(0.05);
    expect(m.takeEvents()).toContainEqual({ type: "point", side: "right" });
    expect(m.ball).toMatchObject({ hitter: null, boosted: false });
    expect(m.effects).toEqual({ left: {}, right: {} });
  });
});

describe("paddle-size and speed effects", () => {
  it("big paddle is 1.6x and lasts 3 own hits", () => {
    const m = served();
    m.effects.left = { big: 3 };
    expect(m.paddleHeight("left")).toBeCloseTo(128);
    hit(m, "right");
    expect(m.effects.left.big).toBe(3);
    hit(m, "left");
    hit(m, "left");
    expect(m.effects.left.big).toBe(1);
    hit(m, "left");
    expect(m.effects.left.big).toBeUndefined();
    expect(m.paddleHeight("left")).toBe(PADDLE.height);
  });
  it("small is applied to the opponent and counts their hits", () => {
    const m = served();
    m.effects.left = { small: 3 };
    expect(m.paddleHeight("right")).toBeCloseTo(48);
    expect(m.paddleHeight("left")).toBe(PADDLE.height);
    hit(m, "left");
    expect(m.effects.left.small).toBe(3);
    hit(m, "right");
    expect(m.effects.left.small).toBe(2);
  });
  it("small paddle misses a ball a normal paddle would reach", () => {
    const m = served();
    m.effects.left = { small: 3 };
    m.paddleY.right = FIELD.height / 2;
    m.ball = ball({
      x: FIELD.width - PADDLE.inset - PADDLE.width - BALL_HALF - 1,
      y: FIELD.height / 2 + 35,
      vx: 300,
      vy: 0,
    });
    m.update(0.02);
    expect(m.ball.vx).toBeGreaterThan(0);
  });
  it("speed boosts the ball the owner hits until the next hit", () => {
    const m = served();
    m.effects.left = { speed: 3 };
    hit(m, "left");
    expect(m.effects.left.speed).toBe(2);
    expect(m.ball.boosted).toBe(true);
    expect(speedOf(m.ball)).toBeCloseTo(ballSpeed(0.04) * 1.5, -1);
    hit(m, "right");
    expect(m.ball.boosted).toBe(false);
    expect(speedOf(m.ball)).toBeCloseTo(ballSpeed(0.06), -1);
  });
  it("boosted ball at 1.5x MAX_SPEED does not tunnel at 30 fps", () => {
    const m = new PongMatch(() => 0);
    m.update(SERVE_DELAY);
    for (let i = 0; i < 1500; i++) {
      m.paddleY.left = m.ball.y;
      m.paddleY.right = m.ball.y;
      m.update(0.02);
    }
    m.ball = ball({ x: 45, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0, boosted: true });
    m.paddleY.left = FIELD.height / 2;
    m.update(1 / 30);
    expect(m.ball.vx).toBeGreaterThan(0);
    expect(m.score.right).toBe(0);
  });
  it("big paddle stays inside the field", () => {
    const m = new PongMatch();
    m.effects.left = { big: 3 };
    m.setTilt("left", -1);
    m.update(1);
    expect(m.paddleY.left).toBeCloseTo(64);
  });
});

// A ball bouncing straight up and down in the middle never meets a paddle.
function shuttle(m: PongMatch): void {
  m.ball = ball({ x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 300 });
}

describe("power-ups on the court", () => {
  it("first power-up spawns 5 s after the serve, inside the middle band", () => {
    const m = new PongMatch(() => 0.5);
    m.update(SERVE_DELAY + 0.001);
    shuttle(m);
    let t = 0;
    while (!m.powerUp && t < 10) {
      m.update(0.01);
      t += 0.01;
    }
    expect(t).toBeCloseTo(POWERUP.firstDelay, 1);
    expect(m.powerUp?.x).toBeGreaterThanOrEqual(FIELD.width * 0.3);
    expect(m.powerUp?.x).toBeLessThanOrEqual(FIELD.width * 0.7);
    expect(m.powerUp?.y).toBeGreaterThanOrEqual(60);
    expect(m.powerUp?.y).toBeLessThanOrEqual(FIELD.height - 60);
  });
  it("uncollected power-up disappears after 8 s", () => {
    const m = served();
    shuttle(m);
    m.powerUp = { kind: "big", x: 300, y: 100, age: POWERUP.lifetime - 0.1 };
    m.update(0.05);
    expect(m.powerUp).not.toBeNull();
    m.update(0.1);
    expect(m.powerUp).toBeNull();
  });
  it("ball with a hitter collects it for the hitter and emits pickup", () => {
    const m = served();
    m.takeEvents();
    m.ball = ball({ x: 400, y: 200, vx: -300, vy: 0, hitter: "right" });
    m.powerUp = { kind: "big", x: 380, y: 200, age: 0 };
    m.update(0.1);
    expect(m.effects.right.big).toBe(POWERUP.hits);
    expect(m.takeEvents()).toContainEqual({ type: "pickup", side: "right", kind: "big" });
    expect(m.powerUp).toBeNull();
  });
  it("freshly served ball passes through", () => {
    const m = served();
    m.ball = ball({ x: 400, y: 200, vx: -300, vy: 0 });
    m.powerUp = { kind: "big", x: 380, y: 200, age: 0 };
    m.update(0.1);
    expect(m.powerUp).not.toBeNull();
    expect(m.effects.left).toEqual({});
    expect(m.effects.right).toEqual({});
  });
  it("picking up an active kind refreshes it to 3", () => {
    const m = served();
    m.effects.right = { shield: 1 };
    m.ball = ball({ x: 400, y: 200, vx: -300, vy: 0, hitter: "right" });
    m.powerUp = { kind: "shield", x: 380, y: 200, age: 0 };
    m.update(0.1);
    expect(m.effects.right.shield).toBe(3);
  });
  it("point clears the court power-up", () => {
    const m = served();
    m.paddleY.left = 30;
    m.ball = ball({ x: 2, y: 400, vx: -300, vy: 0 });
    m.powerUp = { kind: "big", x: 400, y: 100, age: 0 };
    m.update(0.05);
    expect(m.score.right).toBe(1);
    expect(m.powerUp).toBeNull();
  });
});

function bonus(
  b: { x: number; y: number; vx: number; vy: number; owner: "left" | "right" } & Partial<BonusBall>,
): BonusBall {
  return { hitter: b.owner, boosted: false, hits: 0, ...b };
}

describe("multiball", () => {
  it("pickup spawns a slower bonus ball toward the opponent", () => {
    const m = served();
    m.ball = ball({ x: 400, y: 200, vx: -300, vy: 0, hitter: "right" });
    m.powerUp = { kind: "multiball", x: 380, y: 200, age: 0 };
    m.update(0.1);
    expect(m.bonus).toMatchObject({ owner: "right", hitter: "right", hits: 0 });
    expect(m.bonus!.vx).toBeLessThan(0);
    expect(speedOf(m.bonus!)).toBeCloseTo(speedOf(m.ball) * POWERUP.bonusFactor, 0);
    expect(m.effects.right).toEqual({});
  });
  it("bonus past the opponent scores for the owner and resets everything", () => {
    const m = served();
    m.takeEvents();
    shuttle(m);
    m.paddleY.left = 30;
    m.bonus = bonus({ x: 2, y: 400, vx: -200, vy: 0, owner: "right" });
    m.update(0.05);
    expect(m.score).toEqual({ left: 0, right: 1 });
    expect(m.bonus).toBeNull();
    expect(m.ball).toMatchObject({ x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0 });
    expect(m.takeEvents()).toContainEqual({ type: "point", side: "right" });
  });
  it("bonus past the owner disappears with no point", () => {
    const m = served();
    shuttle(m);
    m.paddleY.right = 30;
    m.bonus = bonus({ x: FIELD.width - 2, y: 400, vx: 200, vy: 0, owner: "right" });
    m.update(0.05);
    expect(m.score).toEqual({ left: 0, right: 0 });
    expect(m.bonus).toBeNull();
    expect(m.ball.vy).not.toBe(0); // rally goes on
  });
  it("bonus disappears after 3 paddle hits and those hits count for effects", () => {
    const m = served();
    shuttle(m);
    m.effects.left = { big: 3 };
    m.paddleY.left = FIELD.height / 2;
    m.bonus = bonus({
      x: PADDLE.inset + PADDLE.width + BALL_HALF + 1,
      y: FIELD.height / 2,
      vx: -200,
      vy: 0,
      owner: "right",
      hits: 2,
    });
    m.update(0.02);
    expect(m.bonus).toBeNull();
    expect(m.effects.left.big).toBe(2);
  });
  it("multiball is not offered while a bonus ball is in play", () => {
    const m = new PongMatch(() => 0.7); // 0.7 picks multiball from all five kinds
    m.update(SERVE_DELAY + 0.001);
    shuttle(m);
    m.bonus = bonus({
      x: FIELD.width / 2 + 40,
      y: FIELD.height / 2,
      vx: 0,
      vy: 200,
      owner: "left",
    });
    for (let t = 0; t < 6 && !m.powerUp; t += 0.05) {
      m.update(0.05);
    }
    expect(m.powerUp).not.toBeNull();
    expect(m.powerUp?.kind).not.toBe("multiball");
  });
  it("both balls leaving in one step score once", () => {
    const m = served();
    m.paddleY.left = 30;
    m.paddleY.right = 30;
    m.ball = ball({ x: 2, y: 400, vx: -300, vy: 0 });
    m.bonus = bonus({ x: FIELD.width - 2, y: 400, vx: 200, vy: 0, owner: "left" });
    m.update(0.05);
    expect(m.score.left + m.score.right).toBe(1);
  });
  it("a bonus-ball point can win the match", () => {
    const m = served();
    shuttle(m);
    m.score.left = 4;
    m.paddleY.right = 30;
    m.bonus = bonus({ x: FIELD.width - 2, y: 400, vx: 200, vy: 0, owner: "left" });
    m.update(0.05);
    expect(m.winner).toBe("left");
    const before = { ...m.ball };
    m.update(1);
    expect(m.ball).toEqual(before);
  });
});

describe("shield", () => {
  it("bounces a ball heading out and then breaks", () => {
    const m = served();
    m.takeEvents();
    m.effects.left = { shield: 3 };
    m.paddleY.left = 30;
    m.ball = ball({ x: 40, y: FIELD.height / 2, vx: -300, vy: 0, hitter: "right" });
    m.update(0.15);
    expect(m.ball.vx).toBeGreaterThan(0);
    expect(m.ball.hitter).toBe("right");
    expect(m.score).toEqual({ left: 0, right: 0 });
    expect(m.effects.left.shield).toBeUndefined();
    expect(m.takeEvents()).toContainEqual(
      expect.objectContaining({ type: "shieldSave", side: "left" }),
    );
  });
  it("covers a quarter of the court height, centred", () => {
    const m = served();
    m.effects.left = { shield: 3 };
    m.paddleY.left = FIELD.height - 40;
    m.ball = ball({
      x: 40,
      y: FIELD.height / 2 - SHIELD.height / 2 - BALL_HALF - 2,
      vx: -300,
      vy: 0,
    });
    m.update(0.2);
    expect(m.score.right).toBe(1);
  });
  it("also saves the bonus ball", () => {
    const m = served();
    shuttle(m);
    m.effects.right = { shield: 3 };
    m.paddleY.right = 30;
    m.bonus = bonus({ x: FIELD.width - 40, y: FIELD.height / 2, vx: 200, vy: 0, owner: "right" });
    m.update(0.2);
    expect(m.bonus?.vx).toBeLessThan(0);
    expect(m.effects.right.shield).toBeUndefined();
  });
  it("expires after 3 owner hits", () => {
    const m = served();
    m.effects.left = { shield: 3 };
    hit(m, "left");
    hit(m, "left");
    hit(m, "left");
    expect(m.effects.left.shield).toBeUndefined();
  });
  it("boosted ball at 1.5x MAX_SPEED does not pass through the shield at 30 fps", () => {
    const m = new PongMatch(() => 0);
    m.update(SERVE_DELAY);
    for (let i = 0; i < 1500; i++) {
      m.paddleY.left = m.ball.y;
      m.paddleY.right = m.ball.y;
      m.update(0.02);
    }
    m.effects.left = { shield: 3 };
    m.paddleY.left = 30;
    m.ball = ball({ x: 30, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0, boosted: true });
    m.update(1 / 30);
    expect(m.ball.vx).toBeGreaterThan(0);
    expect(m.score.right).toBe(0);
  });
});
