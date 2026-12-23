import { describe, expect, it } from "vite-plus/test";
import { MATCH, VolleyMatch } from "./match.ts";
import { DIVE } from "./player.ts";
import { PACE, createPacer, paceOf, saving } from "./pace.ts";

/** A rally with the ball low over `x` of the left half, "a" having just dived for it from x = -4. */
function dived(x: number): VolleyMatch {
  const m = new VolleyMatch(["a", "b", "c", "d"], () => 0.5);
  m.input("a", { button: "a", down: true });
  Object.assign(m.ball.pos, { x, y: 1.6, z: 0 });
  Object.assign(m.ball.vel, { x: 0, y: -3, z: 0 });
  Object.assign(m.players[0], { pos: { x: -4, z: 0 }, mode: "dive", heading: { x: -1, z: 0 } });
  m.touches = { team: "right", count: 1, last: "b" };
  return m;
}

describe("slow motion", () => {
  it("runs slower for a while, then as usual", () => {
    expect(paceOf(0)).toBe(PACE.slow);
    expect(paceOf(PACE.slowFor)).toBe(1);
    expect(paceOf(Infinity)).toBe(1);
    expect(PACE.lead).toBeLessThan(PACE.slow * PACE.slowFor);
  });

  it("is for a diver about to reach the ball", () => {
    const m = dived(-5);
    expect(saving(m)).toBe(m.players[0]);
  });

  it("is not for a dive that will miss", () => {
    expect(saving(dived(-7.5))).toBeDefined(); // within reach of where the slide ends
    expect(saving(dived(-0.5))).toBeUndefined(); // behind them
  });

  it("is not without a dive, even for the ball that wins the match", () => {
    const m = dived(-5);
    m.players[0].mode = "stand";
    m.time = MATCH.length;
    expect(saving(m)).toBeUndefined();
  });

  it("starts once for a dive, looking at the diver, unless calm", () => {
    const m = dived(-5);
    const pace = createPacer(m, false);
    const calm = createPacer(m, true);
    expect(pace.step(MATCH.step)).toBeCloseTo(MATCH.step * PACE.slow);
    expect(pace.focus).toBe(m.players[0].pos);
    expect(calm.step(MATCH.step)).toBe(MATCH.step);
    expect(calm.focus).toBeNull();
    m.players[0].downFor = DIVE.saved;
    expect(pace.step(PACE.slowFor)).toBe(PACE.slowFor);
    expect(pace.focus).toBeNull();
  });
});
