import { buildScene, createWorld, Script, writeScene } from "@couch/engine";
import type { GameEvent } from "@couch/engine";
import { describe, expect, it, vi } from "vite-plus/test";
import { Couch, couchInput, phoneSource } from "../couch/index.ts";
import type { GameResult, Player } from "../couch/index.ts";
import { pongOwner } from "./index.ts";
import { POWERUP } from "./powerups.ts";
import type { PowerUpKind } from "./powerups.ts";
import {
  BALL_HALF,
  BASE_SPEED,
  FIELD,
  MAX_SPEED,
  PADDLE,
  SHIELD,
  SERVE_DELAY,
  WIN_SCORE,
  SPEED_UP_PER_SECOND,
  ballSpeed,
  paddleHeight,
  tiltToPaddleY,
} from "./rules.ts";
import type { Side } from "./rules.ts";
import json from "./scene.json";
import type { Ball } from "./scripts/Ball.ts";
import { bonusBall, mainBall } from "./scripts/Ball.ts";
import { scripts } from "./scripts/index.ts";
import { Match } from "./scripts/Match.ts";
import { Paddle } from "./scripts/Paddle.ts";
import { PowerUp } from "./scripts/PowerUp.ts";
import { systems } from "./systems/index.ts";

const p1: Player = { id: "p1", name: "One", index: 0, color: "#ff0000" };
const p2: Player = { id: "p2", name: "Two", index: 1, color: "#0000ff" };

// Builds Pong headlessly. `events()` returns what systems emitted since the last call and forgets it.
async function pong(random: () => number = () => 0.5, end?: (result: GameResult) => void) {
  let collected: Array<GameEvent> = [];
  // Systems' events reach scripts' update() in the same frame, so a script collects them.
  class Collector extends Script {
    update() {
      collected.push(...this.world.events());
    }
  }
  const registry = { ...scripts, Collector };
  const world = await createWorld({
    scene: json,
    scripts: registry,
    systems,
    input: couchInput("tilt", [p1, p2], pongOwner),
    services: [new Couch([p1, p2], end ?? (() => {}))],
    random,
    maxStep: 1 / 120,
  });
  world.spawn("Collector");
  const paddles = world.all(Paddle);
  return {
    world,
    match: world.first(Match),
    paddle: (side: Side) => paddles.find((p) => p.params.side === side)!,
    ball: mainBall(world),
    bonus: bonusBall(world),
    powerUp: world.first(PowerUp),
    events: () => {
      const out = collected;
      collected = [];
      return out;
    },
  };
}
type Pong = Awaited<ReturnType<typeof pong>>;

type BallState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hitter?: Side | null;
  boosted?: boolean;
};

// Puts a ball in play with exactly this state.
function setBall(b: Ball, s: BallState): void {
  b.reset();
  b.active = true;
  b.x = s.x;
  b.y = s.y;
  b.vx = s.vx;
  b.vy = s.vy;
  b.hitter = s.hitter ?? null;
  b.boosted = s.boosted ?? false;
}

// Puts the bonus ball in play; its hitter defaults to its owner.
function setBonus(b: Ball, s: BallState & { owner: Side; hits?: number }): void {
  setBall(b, { hitter: s.owner, ...s });
  b.owner = s.owner;
  b.hits = s.hits ?? 0;
}

function setPowerUp(p: PowerUp, s: { kind: PowerUpKind; x: number; y: number; age: number }) {
  p.active = true;
  p.kind = s.kind;
  p.x = s.x;
  p.y = s.y;
  p.age = s.age;
}

async function served(): Promise<Pong> {
  const g = await pong(() => 0.5);
  g.world.step(SERVE_DELAY + 0.001);
  return g;
}

const speedOf = (b: Ball) => Math.hypot(b.vx, b.vy);
const stateOf = (b: Ball) => ({
  x: b.x,
  y: b.y,
  vx: b.vx,
  vy: b.vy,
  hitter: b.hitter,
  boosted: b.boosted,
});

// Sends the ball into a paddle at the field's middle height and lets it bounce.
function hit(g: Pong, side: Side): void {
  g.paddle(side).y = FIELD.height / 2;
  const x =
    side === "left"
      ? PADDLE.inset + PADDLE.width + BALL_HALF + 1
      : FIELD.width - PADDLE.inset - PADDLE.width - BALL_HALF - 1;
  setBall(g.ball, { x, y: FIELD.height / 2, vx: side === "left" ? -300 : 300, vy: 0 });
  g.world.step(0.02);
}

// Rallies until the ball is at MAX_SPEED, paddles tracking the ball.
function rallyToMaxSpeed(g: Pong): void {
  for (let i = 0; i < 1500; i++) {
    g.paddle("left").y = g.ball.y;
    g.paddle("right").y = g.ball.y;
    g.world.step(0.02);
  }
}

// As saved text: JSON has no -0, and a light's `target` is a fresh id on every load.
const text = (scene: unknown) =>
  JSON.stringify(scene, (key, value: unknown) => (key === "target" ? undefined : value));

describe("scene file", () => {
  it("holds every placed object: building it adds nothing that would be saved", () => {
    expect(text(writeScene(buildScene(json, scripts)))).toBe(text(json));
  });
});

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
  it("waits SERVE_DELAY before moving the ball", async () => {
    const g = await pong(() => 0);
    g.world.step(SERVE_DELAY / 2);
    expect(g.ball.x).toBeCloseTo(FIELD.width / 2, 9);
    expect(g.ball.y).toBeCloseTo(FIELD.height / 2, 9);
    g.world.step(SERVE_DELAY);
    expect(g.ball.x).not.toBeCloseTo(FIELD.width / 2, 9);
  });
  it("bounces off the top wall", async () => {
    const g = await pong();
    g.world.step(SERVE_DELAY + 0.001); // substep rounding: make sure the serve happened
    setBall(g.ball, { x: 400, y: 5, vx: 0, vy: -300 });
    g.world.step(0.05);
    expect(g.ball.vy).toBeGreaterThan(0);
  });
  it("reflects off a paddle", async () => {
    const g = await pong();
    g.world.step(SERVE_DELAY);
    g.paddle("left").y = 225;
    setBall(g.ball, { x: PADDLE.inset + PADDLE.width + BALL_HALF + 1, y: 225, vx: -300, vy: 0 });
    g.world.step(0.02);
    expect(g.ball.vx).toBeGreaterThan(0);
  });
  it("scores for right when ball leaves left edge, then re-serves from centre at base speed", async () => {
    const g = await pong();
    g.world.step(SERVE_DELAY + 0.001); // substep rounding: make sure the serve happened
    g.paddle("left").y = 30; // out of the way
    setBall(g.ball, { x: 2, y: 400, vx: -300, vy: 0 });
    g.world.step(0.05);
    expect(g.match.score).toEqual({ left: 0, right: 1 });
    expect(g.ball.x).toBeCloseTo(FIELD.width / 2, 9);
    expect(g.ball.y).toBeCloseTo(FIELD.height / 2, 9);
    g.world.step(SERVE_DELAY + 0.001);
    expect(speedOf(g.ball)).toBeCloseTo(BASE_SPEED, 0);
  });
  it("ball speeds up over time during a rally", async () => {
    const g = await pong();
    g.world.step(SERVE_DELAY);
    for (let i = 0; i < 50; i++) {
      g.paddle("left").y = g.ball.y;
      g.paddle("right").y = g.ball.y;
      g.world.step(0.02);
    } // paddles track the ball: rally never ends
    expect(speedOf(g.ball)).toBeCloseTo(ballSpeed(1), 0);
  });
  it("does not tunnel through a paddle at a low frame rate", async () => {
    const g = await pong(() => 0);
    g.world.step(SERVE_DELAY);
    rallyToMaxSpeed(g);
    expect(speedOf(g.ball)).toBeCloseTo(MAX_SPEED, 0);
    setBall(g.ball, { x: 45, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0 });
    g.paddle("left").y = FIELD.height / 2;
    g.world.step(1 / 30);
    expect(g.ball.vx).toBeGreaterThan(0);
    expect(g.match.score.right).toBe(0);
  });
  it("is first to 5", async () => {
    const g = await pong();
    expect(WIN_SCORE).toBe(5);
    g.match.score = { left: 4, right: 4 };
    expect(g.match.winner).toBeNull();
  });
  it("declares a winner at 5 and stops updating", async () => {
    const g = await pong();
    g.match.score = { left: 5, right: 1 };
    expect(g.match.winner).toBe("left");
    const before = stateOf(g.ball);
    g.world.step(1);
    expect(stateOf(g.ball)).toEqual(before);
  });
  it("setTilt eases paddle toward target, limited by maxSpeed", async () => {
    const g = await pong();
    g.world.send(phoneSource(p1.id), { tilt: 1 });
    g.world.step(0.01);
    expect(g.paddle("left").y).toBeCloseTo(FIELD.height / 2 + PADDLE.maxSpeed * 0.01);
    g.world.step(1);
    expect(g.paddle("left").y).toBeCloseTo(tiltToPaddleY(1));
  });
  it("smooths small tilt changes instead of jumping to them", async () => {
    const g = await pong();
    g.world.send(phoneSource(p1.id), { tilt: 0.1 });
    g.world.step(1 / 60);
    const target = tiltToPaddleY(0.1);
    expect(g.paddle("left").y).toBeGreaterThan(FIELD.height / 2);
    expect(g.paddle("left").y).toBeLessThan(target - (target - FIELD.height / 2) / 2);
  });
  it("ignores input that is not a tilt", async () => {
    const g = await pong();
    for (const data of [null, 5, {}, { tilt: "1" }, { dpad: "up" }]) {
      g.world.send(phoneSource(p1.id), data);
      g.world.step(0.1);
      expect(g.paddle("left").y).toBeCloseTo(FIELD.height / 2, 9);
    }
    g.world.send(phoneSource(p2.id), { tilt: 1 });
    g.world.step(0.01);
    g.world.send(phoneSource(p2.id), { tilt: null });
    g.world.step(1);
    expect(g.paddle("right").y).toBeCloseTo(tiltToPaddleY(1)); // keeps the last good target
    expect(g.paddle("left").y).toBeCloseTo(FIELD.height / 2, 9);
  });
});

describe("ball ownership and events", () => {
  it("paddle hit sets hitter and emits hit once", async () => {
    const g = await served();
    g.events();
    hit(g, "left");
    expect(g.ball.hitter).toBe("left");
    expect(g.events()).toContainEqual(expect.objectContaining({ type: "hit", side: "left" }));
    expect(g.events()).toEqual([]);
  });
  it("point emits event, resets ownership and wipes all effects", async () => {
    const g = await served();
    g.match.effects.left = { big: 2 };
    g.match.effects.right = { shield: 3, speed: 1 };
    g.paddle("left").y = 30;
    setBall(g.ball, { x: 2, y: 400, vx: -300, vy: 0, hitter: "left", boosted: true });
    g.world.step(0.05);
    expect(g.events()).toContainEqual({ type: "point", side: "right" });
    expect(g.ball).toMatchObject({ hitter: null, boosted: false });
    expect(g.match.effects).toEqual({ left: {}, right: {} });
  });
});

describe("paddle-size and speed effects", () => {
  it("big paddle is 1.6x and lasts 3 own hits", async () => {
    const g = await served();
    g.match.effects.left = { big: 3 };
    expect(paddleHeight(g.match.effects, "left")).toBeCloseTo(128);
    hit(g, "right");
    expect(g.match.effects.left.big).toBe(3);
    hit(g, "left");
    hit(g, "left");
    expect(g.match.effects.left.big).toBe(1);
    hit(g, "left");
    expect(g.match.effects.left.big).toBeUndefined();
    expect(paddleHeight(g.match.effects, "left")).toBe(PADDLE.height);
  });
  it("small is applied to the opponent and counts their hits", async () => {
    const g = await served();
    g.match.effects.left = { small: 3 };
    expect(paddleHeight(g.match.effects, "right")).toBeCloseTo(48);
    expect(paddleHeight(g.match.effects, "left")).toBe(PADDLE.height);
    hit(g, "left");
    expect(g.match.effects.left.small).toBe(3);
    hit(g, "right");
    expect(g.match.effects.left.small).toBe(2);
  });
  it("small paddle misses a ball a normal paddle would reach", async () => {
    const g = await served();
    g.match.effects.left = { small: 3 };
    g.paddle("right").y = FIELD.height / 2;
    setBall(g.ball, {
      x: FIELD.width - PADDLE.inset - PADDLE.width - BALL_HALF - 1,
      y: FIELD.height / 2 + 35,
      vx: 300,
      vy: 0,
    });
    g.world.step(0.02);
    expect(g.ball.vx).toBeGreaterThan(0);
  });
  it("speed boosts the ball the owner hits until the next hit", async () => {
    const g = await served();
    g.match.effects.left = { speed: 3 };
    hit(g, "left");
    expect(g.match.effects.left.speed).toBe(2);
    expect(g.ball.boosted).toBe(true);
    expect(speedOf(g.ball)).toBeCloseTo(ballSpeed(0.04) * 1.5, -1);
    hit(g, "right");
    expect(g.ball.boosted).toBe(false);
    expect(speedOf(g.ball)).toBeCloseTo(ballSpeed(0.06), -1);
  });
  it("boosted ball at 1.5x MAX_SPEED does not tunnel at 30 fps", async () => {
    const g = await pong(() => 0);
    g.world.step(SERVE_DELAY);
    rallyToMaxSpeed(g);
    setBall(g.ball, { x: 45, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0, boosted: true });
    g.paddle("left").y = FIELD.height / 2;
    g.world.step(1 / 30);
    expect(g.ball.vx).toBeGreaterThan(0);
    expect(g.match.score.right).toBe(0);
  });
  it("big paddle stays inside the field", async () => {
    const g = await pong();
    g.match.effects.left = { big: 3 };
    g.world.send(phoneSource(p1.id), { tilt: -1 });
    g.world.step(1);
    expect(g.paddle("left").y).toBeCloseTo(64);
  });
});

// A ball bouncing straight up and down in the middle never meets a paddle.
function shuttle(g: Pong): void {
  setBall(g.ball, { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 300 });
}

describe("power-ups on the court", () => {
  it("first power-up spawns 5 s after the serve, inside the middle band", async () => {
    const g = await pong(() => 0.5);
    g.world.step(SERVE_DELAY + 0.001);
    shuttle(g);
    let t = 0;
    while (!g.powerUp.active && t < 10) {
      g.world.step(0.01);
      t += 0.01;
    }
    expect(t).toBeCloseTo(POWERUP.firstDelay, 1);
    expect(g.powerUp.x).toBeGreaterThanOrEqual(FIELD.width * 0.3);
    expect(g.powerUp.x).toBeLessThanOrEqual(FIELD.width * 0.7);
    expect(g.powerUp.y).toBeGreaterThanOrEqual(60);
    expect(g.powerUp.y).toBeLessThanOrEqual(FIELD.height - 60);
  });
  it("uncollected power-up disappears after 8 s", async () => {
    const g = await served();
    shuttle(g);
    setPowerUp(g.powerUp, { kind: "big", x: 300, y: 100, age: POWERUP.lifetime - 0.1 });
    g.world.step(0.05);
    expect(g.powerUp.active).toBe(true);
    g.world.step(0.1);
    expect(g.powerUp.active).toBe(false);
  });
  it("ball with a hitter collects it for the hitter and emits pickup", async () => {
    const g = await served();
    g.events();
    setBall(g.ball, { x: 400, y: 200, vx: -300, vy: 0, hitter: "right" });
    setPowerUp(g.powerUp, { kind: "big", x: 380, y: 200, age: 0 });
    g.world.step(0.1);
    expect(g.match.effects.right.big).toBe(POWERUP.hits);
    expect(g.events()).toContainEqual({ type: "pickup", side: "right", kind: "big" });
    expect(g.powerUp.active).toBe(false);
  });
  it("freshly served ball passes through", async () => {
    const g = await served();
    setBall(g.ball, { x: 400, y: 200, vx: -300, vy: 0 });
    setPowerUp(g.powerUp, { kind: "big", x: 380, y: 200, age: 0 });
    g.world.step(0.1);
    expect(g.powerUp.active).toBe(true);
    expect(g.match.effects.left).toEqual({});
    expect(g.match.effects.right).toEqual({});
  });
  it("picking up an active kind refreshes it to 3", async () => {
    const g = await served();
    g.match.effects.right = { shield: 1 };
    setBall(g.ball, { x: 400, y: 200, vx: -300, vy: 0, hitter: "right" });
    setPowerUp(g.powerUp, { kind: "shield", x: 380, y: 200, age: 0 });
    g.world.step(0.1);
    expect(g.match.effects.right.shield).toBe(3);
  });
  it("point clears the court power-up", async () => {
    const g = await served();
    g.paddle("left").y = 30;
    setBall(g.ball, { x: 2, y: 400, vx: -300, vy: 0 });
    setPowerUp(g.powerUp, { kind: "big", x: 400, y: 100, age: 0 });
    g.world.step(0.05);
    expect(g.match.score.right).toBe(1);
    expect(g.powerUp.active).toBe(false);
  });
});

describe("multiball", () => {
  it("pickup spawns a slower bonus ball toward the opponent", async () => {
    const g = await served();
    setBall(g.ball, { x: 400, y: 200, vx: -300, vy: 0, hitter: "right" });
    setPowerUp(g.powerUp, { kind: "multiball", x: 380, y: 200, age: 0 });
    g.world.step(0.1);
    expect(g.bonus.active).toBe(true);
    expect(g.bonus).toMatchObject({ owner: "right", hitter: "right", hits: 0 });
    expect(g.bonus.vx).toBeLessThan(0);
    expect(speedOf(g.bonus)).toBeCloseTo(speedOf(g.ball) * POWERUP.bonusFactor, 0);
    expect(g.match.effects.right).toEqual({});
  });
  it("bonus past the opponent scores for the owner and resets everything", async () => {
    const g = await served();
    g.events();
    shuttle(g);
    g.paddle("left").y = 30;
    setBonus(g.bonus, { x: 2, y: 400, vx: -200, vy: 0, owner: "right" });
    g.world.step(0.05);
    expect(g.match.score).toEqual({ left: 0, right: 1 });
    expect(g.bonus.active).toBe(false);
    expect(g.ball.x).toBeCloseTo(FIELD.width / 2, 9);
    expect(g.ball.y).toBeCloseTo(FIELD.height / 2, 9);
    expect(g.ball).toMatchObject({ vx: 0, vy: 0 });
    expect(g.events()).toContainEqual({ type: "point", side: "right" });
  });
  it("bonus past the owner disappears with no point", async () => {
    const g = await served();
    shuttle(g);
    g.paddle("right").y = 30;
    setBonus(g.bonus, { x: FIELD.width - 2, y: 400, vx: 200, vy: 0, owner: "right" });
    g.world.step(0.05);
    expect(g.match.score).toEqual({ left: 0, right: 0 });
    expect(g.bonus.active).toBe(false);
    expect(g.ball.vy).not.toBe(0); // rally goes on
  });
  it("bonus disappears after 3 paddle hits and those hits count for effects", async () => {
    const g = await served();
    shuttle(g);
    g.match.effects.left = { big: 3 };
    g.paddle("left").y = FIELD.height / 2;
    setBonus(g.bonus, {
      x: PADDLE.inset + PADDLE.width + BALL_HALF + 1,
      y: FIELD.height / 2,
      vx: -200,
      vy: 0,
      owner: "right",
      hits: 2,
    });
    g.world.step(0.02);
    expect(g.bonus.active).toBe(false);
    expect(g.match.effects.left.big).toBe(2);
  });
  it("multiball is not offered while a bonus ball is in play", async () => {
    const g = await pong(() => 0.7); // 0.7 picks multiball from all five kinds
    g.world.step(SERVE_DELAY + 0.001);
    shuttle(g);
    setBonus(g.bonus, {
      x: FIELD.width / 2 + 40,
      y: FIELD.height / 2,
      vx: 0,
      vy: 200,
      owner: "left",
    });
    for (let t = 0; t < 6 && !g.powerUp.active; t += 0.05) {
      g.world.step(0.05);
    }
    expect(g.powerUp.active).toBe(true);
    expect(g.powerUp.kind).not.toBe("multiball");
  });
  it("both balls leaving in one step score once", async () => {
    const g = await served();
    g.paddle("left").y = 30;
    g.paddle("right").y = 30;
    setBall(g.ball, { x: 2, y: 400, vx: -300, vy: 0 });
    setBonus(g.bonus, { x: FIELD.width - 2, y: 400, vx: 200, vy: 0, owner: "left" });
    g.world.step(0.05);
    expect(g.match.score.left + g.match.score.right).toBe(1);
  });
  it("a bonus-ball point can win the match", async () => {
    const g = await served();
    shuttle(g);
    g.match.score.left = 4;
    g.paddle("right").y = 30;
    setBonus(g.bonus, { x: FIELD.width - 2, y: 400, vx: 200, vy: 0, owner: "left" });
    g.world.step(0.05);
    expect(g.match.winner).toBe("left");
    const before = stateOf(g.ball);
    g.world.step(1);
    expect(stateOf(g.ball)).toEqual(before);
  });
});

describe("shield", () => {
  it("bounces a ball heading out and then breaks", async () => {
    const g = await served();
    g.events();
    g.match.effects.left = { shield: 3 };
    g.paddle("left").y = 30;
    setBall(g.ball, { x: 40, y: FIELD.height / 2, vx: -300, vy: 0, hitter: "right" });
    g.world.step(0.15);
    expect(g.ball.vx).toBeGreaterThan(0);
    expect(g.ball.hitter).toBe("right");
    expect(g.match.score).toEqual({ left: 0, right: 0 });
    expect(g.match.effects.left.shield).toBeUndefined();
    expect(g.events()).toContainEqual(
      expect.objectContaining({ type: "shieldSave", side: "left" }),
    );
  });
  it("covers a quarter of the court height, centred", async () => {
    const g = await served();
    g.match.effects.left = { shield: 3 };
    g.paddle("left").y = FIELD.height - 40;
    setBall(g.ball, {
      x: 40,
      y: FIELD.height / 2 - SHIELD.height / 2 - BALL_HALF - 2,
      vx: -300,
      vy: 0,
    });
    g.world.step(0.2);
    expect(g.match.score.right).toBe(1);
  });
  it("also saves the bonus ball", async () => {
    const g = await served();
    shuttle(g);
    g.match.effects.right = { shield: 3 };
    g.paddle("right").y = 30;
    setBonus(g.bonus, { x: FIELD.width - 40, y: FIELD.height / 2, vx: 200, vy: 0, owner: "right" });
    g.world.step(0.2);
    expect(g.bonus.vx).toBeLessThan(0);
    expect(g.match.effects.right.shield).toBeUndefined();
  });
  it("expires after 3 owner hits", async () => {
    const g = await served();
    g.match.effects.left = { shield: 3 };
    hit(g, "left");
    hit(g, "left");
    hit(g, "left");
    expect(g.match.effects.left.shield).toBeUndefined();
  });
  it("boosted ball at 1.5x MAX_SPEED does not pass through the shield at 30 fps", async () => {
    const g = await pong(() => 0);
    g.world.step(SERVE_DELAY);
    rallyToMaxSpeed(g);
    g.match.effects.left = { shield: 3 };
    g.paddle("left").y = 30;
    setBall(g.ball, { x: 30, y: FIELD.height / 2, vx: -MAX_SPEED, vy: 0, boosted: true });
    g.world.step(1 / 30);
    expect(g.ball.vx).toBeGreaterThan(0);
    expect(g.match.score.right).toBe(0);
  });
});

describe("ending", () => {
  it("ends the game once, 1 s after the winning point, winner first", async () => {
    const end = vi.fn<(result: GameResult) => void>();
    const g = await pong(() => 0.5, end);
    g.world.step(SERVE_DELAY + 0.001);
    g.match.score = { left: 2, right: 4 };
    setBall(g.ball, { x: -BALL_HALF - 1, y: 400, vx: -300, vy: 0 }); // already out: the point is in the first substep
    g.world.step(1 / 120);
    expect(g.match.winner).toBe("right");
    g.world.step(0.99);
    expect(end).not.toHaveBeenCalled();
    g.world.step(0.02);
    expect(end).toHaveBeenCalledTimes(1);
    g.world.step(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith({
      scores: [
        { playerId: p2.id, score: 5 },
        { playerId: p1.id, score: 2 },
      ],
    });
  });
});
