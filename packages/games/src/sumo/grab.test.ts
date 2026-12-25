import { describe, expect, it } from "vite-plus/test";
import { breakGrab, startGrab, stepGrab, throwOff } from "./grab.ts";
import { SUMO, newWrestler, setMode } from "./sumo.ts";

function pair(meter = 0) {
  const by = newWrestler("a");
  const victim = Object.assign(newWrestler("b"), { pos: { x: 2.4, y: 0 }, meter });
  setMode(by, "roll");
  setMode(victim, "stunned");
  startGrab(by, victim);
  return { by, victim };
}

const gap = (a: { pos: { x: number; y: number } }, b: { pos: { x: number; y: number } }) =>
  Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);

describe("grab", () => {
  it("holds the two together, the grabber standing", () => {
    const { by, victim } = pair();
    expect([by.mode, victim.mode]).toEqual(["grab", "held"]);
    expect([by.partner, victim.partner]).toEqual(["b", "a"]);
    expect(by.vel).toEqual({ x: 0, y: 0 });
  });

  it("circles the victim round the grabber", () => {
    const { by, victim } = pair();
    const seen = new Set<number>();
    for (let t = SUMO.grab.pull; t < SUMO.grab.time - 0.05; t += 0.1) {
      by.modeTime = t;
      expect(stepGrab(by, victim)).toBe(false);
      expect(gap(by, victim)).toBeCloseTo(SUMO.grab.hold * 2 * SUMO.radius);
      seen.add(Math.round(Math.atan2(victim.pos.y - by.pos.y, victim.pos.x - by.pos.x)));
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it("aims with the stick and says when it is time", () => {
    const { by, victim } = pair();
    by.stick = { x: 0, y: 1 };
    by.modeTime = SUMO.grab.time;
    expect(stepGrab(by, victim)).toBe(true);
    expect(by.heading).toBeCloseTo(Math.PI / 2);
  });

  it.each([
    [0, 9],
    [1, 18],
  ])("throws one with meter %s %s m the way the grabber faces", (meter, far) => {
    const { by, victim } = pair(meter);
    by.heading = 0;
    throwOff(by, victim);
    expect([by.mode, victim.mode]).toEqual(["recover", "thrown"]);
    expect(victim.vel.x * SUMO.grab.flight).toBeCloseTo(far);
    expect(victim.vel.y).toBeCloseTo(0);
    expect(victim.touchedBy).toBe("a");
  });

  it("lets go of them when broken", () => {
    const { by, victim } = pair();
    breakGrab(by, victim);
    expect(victim.mode).toBe("walk");
    expect([by.partner, victim.partner]).toEqual([null, null]);
  });
});
