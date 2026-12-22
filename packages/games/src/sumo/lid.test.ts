import { describe, expect, it } from "vite-plus/test";
import { RADIUS, onFloor } from "./floor.ts";
import { LID, Lid } from "./lid.ts";

const random = () => 0.5; // the lid stands at angle π, on the left

function up() {
  const lid = new Lid();
  lid.step(LID.first + 0.01, false, random);
  return lid;
}

describe("lid", () => {
  it("appears on the rim after a while, and only one", () => {
    const lid = new Lid();
    expect(lid.step(LID.first - 1, false, random)).toEqual([]);
    expect(lid.pos).toBeNull();
    expect(lid.step(1.01, false, random)).toEqual(["up"]);
    expect(lid.pos!.x).toBeCloseTo(LID.inset - RADIUS);
    expect(lid.pos!.y).toBeCloseTo(0);
    expect(lid.step(100, false, random)).toEqual([]);
  });

  it("keeps clear of what already stands on the rim", () => {
    let turn = 0;
    const lid = new Lid();
    lid.step(LID.first + 0.01, false, () => [0, 0.25][turn++] ?? 0.5, [
      { pos: { x: RADIUS - LID.inset, y: 0 }, radius: 1 },
    ]);
    expect(lid.pos!.y).toBeCloseTo(RADIUS - LID.inset);
  });

  it("warns, then drifts away from where it stood, then levels", () => {
    const lid = up();
    lid.strike("a");
    expect(lid.pos).toBeNull();
    expect(lid.tilt).toMatchObject({ by: "a" });
    expect(Math.cos(lid.tilt!.dir)).toBeCloseTo(1);
    expect(lid.push()).toEqual({ x: 0, y: 0 });
    expect(lid.step(LID.warn + 0.01, false, random)).toEqual(["tip"]);
    lid.step(LID.ramp, false, random);
    expect(lid.push().x).toBeCloseTo(LID.slide);
    expect(lid.step(LID.tip, false, random)).toEqual(["level"]);
    expect(lid.push()).toEqual({ x: 0, y: 0 });
    expect(lid.tilt).toBeNull();
  });

  it("puts up the next one a while after the tilt ends", () => {
    const lid = up();
    lid.strike("a");
    lid.step(LID.warn + 0.01, false, random);
    lid.step(LID.tip, false, random);
    expect(lid.step(LID.again - 1, false, random)).toEqual([]);
    expect(lid.step(1.01, false, random)).toEqual(["up"]);
  });

  it("goes with the slice it stands on, and another comes", () => {
    const lid = new Lid();
    lid.step(LID.first + 0.01, false, () => 0);
    lid.step(0.1, true, random);
    expect(lid.pos).toBeNull();
    expect(lid.step(LID.again + 0.1, true, random)).toEqual(["up"]);
  });

  it("never comes up on the gap", () => {
    for (let i = 0; i < 20; i++) {
      const lid = new Lid();
      lid.step(LID.first + 0.01, true, () => i / 20);
      expect(onFloor(lid.pos!, true, LID.radius)).toBe(true);
    }
  });
});
