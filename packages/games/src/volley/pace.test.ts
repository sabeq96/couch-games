import { describe, expect, it } from "vite-plus/test";
import { BALL } from "./ball.ts";
import { HOOKS } from "./hooks.ts";
import { MATCH, VolleyMatch } from "./match.ts";
import { PACE, createPacer, isDeciding, paceOf } from "./pace.ts";

/** A rally with the ball high over an empty spot of the right half. */
function falling(): VolleyMatch {
  const m = new VolleyMatch(["a", "b", "c", "d"], () => 0.5);
  m.input("a", { button: "a", down: true });
  Object.assign(m.ball.pos, { x: 6.5, y: 4, z: 0 });
  Object.assign(m.ball.vel, { x: 0, y: 0, z: 0 });
  m.update(MATCH.step);
  return m;
}

/** Steps to the point; the height of the ball when it was first deciding. */
function firstDeciding(m: VolleyMatch): number | null {
  let height: number | null = null;
  for (let i = 0; i < 600 && m.phase === "rally"; i++) {
    if (height === null && isDeciding(m)) {
      height = m.ball.pos.y;
    }
    m.update(MATCH.step);
  }
  expect(m.phase).toBe("point");
  return height;
}

describe("slow motion", () => {
  it("runs at 0.4 for 0.8 s, then as usual", () => {
    expect(PACE).toMatchObject({ slow: 0.4, slowFor: 0.8 });
    expect(paceOf(0)).toBe(0.4);
    expect(paceOf(0.79)).toBe(0.4);
    expect(paceOf(0.8)).toBe(1);
    expect(paceOf(Infinity)).toBe(1);
    // One ball starts it once.
    expect(PACE.lead).toBeLessThan(PACE.slow * PACE.slowFor);
  });

  it("starts while the last ball of a hot rally is still in the air", () => {
    const m = falling();
    m.crossings = HOOKS.hotAt;
    expect(isDeciding(m)).toBe(false); // still high
    expect(firstDeciding(m)).toBeGreaterThan(BALL.radius + 0.5);
    expect(isDeciding(m)).toBe(false); // it is down
  });

  it("is not for an ordinary point", () => {
    expect(firstDeciding(falling())).toBeNull();
  });

  it("starts for the ball that wins the match", () => {
    const m = falling();
    m.time = MATCH.length;
    expect(firstDeciding(m)).toBeGreaterThan(BALL.radius + 0.5);
  });

  it("is not for a late ball that only levels the score", () => {
    const m = falling();
    m.time = MATCH.length;
    m.score.right = 2; // the left side is about to make it 2 all
    expect(firstDeciding(m)).toBeNull();
  });

  it("waits while someone stands under the ball", () => {
    const m = falling();
    m.crossings = HOOKS.hotAt;
    Object.assign(m.players[1].pos, { x: 6.5, z: 0 });
    for (let i = 0; i < 600 && m.ball.vel.y <= 0; i++) {
      expect(isDeciding(m)).toBe(false);
      m.update(MATCH.step);
    }
    expect(m.ball.vel.y).toBeGreaterThan(0); // bumped
  });

  it("slows the frames for a deciding ball, unless calm", () => {
    const m = falling();
    m.time = MATCH.length;
    const pace = createPacer(m, false);
    const calm = createPacer(m, true);
    while (!isDeciding(m)) {
      expect(pace(MATCH.step)).toBe(MATCH.step);
      m.update(MATCH.step);
    }
    expect(pace(MATCH.step)).toBeCloseTo(MATCH.step * PACE.slow);
    expect(calm(MATCH.step)).toBe(MATCH.step);
  });
});
