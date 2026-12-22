import { describe, expect, it } from "vite-plus/test";
import { GONG, Gong } from "./gong.ts";

const random = () => 0; // the gong stands at angle 0

function up(radius = 15) {
  const gong = new Gong();
  gong.step(GONG.first + 0.01, radius, random);
  return gong;
}

describe("gong", () => {
  it("appears on the rim after a while, and only one", () => {
    const gong = new Gong();
    expect(gong.step(GONG.first - 1, 15, random)).toEqual([]);
    expect(gong.pos).toBeNull();
    expect(gong.step(1.01, 15, random)).toEqual(["up"]);
    expect(gong.pos).toEqual({ x: 15 - GONG.inset, y: 0 });
    expect(gong.step(100, 15, random)).toEqual([]);
  });

  it("keeps clear of what already stands on the rim", () => {
    let turn = 0;
    const gong = new Gong();
    gong.step(GONG.first + 0.01, 15, () => [0, 0.25][turn++] ?? 0.5, [
      { pos: { x: 15 - GONG.inset, y: 0 }, radius: 1 },
    ]);
    expect(gong.pos!.y).toBeCloseTo(15 - GONG.inset);
  });

  it("warns, then drifts away from where it stood, then levels", () => {
    const gong = up();
    gong.strike("a");
    expect(gong.pos).toBeNull();
    expect(gong.tilt).toMatchObject({ by: "a" });
    expect(Math.cos(gong.tilt!.dir)).toBeCloseTo(-1);
    expect(gong.push()).toEqual({ x: 0, y: 0 });
    expect(gong.step(GONG.warn + 0.01, 15, random)).toEqual(["tip"]);
    gong.step(GONG.ramp, 15, random);
    expect(gong.push().x).toBeCloseTo(-GONG.slide);
    expect(gong.step(GONG.tip, 15, random)).toEqual(["level"]);
    expect(gong.push()).toEqual({ x: 0, y: 0 });
    expect(gong.tilt).toBeNull();
  });

  it("puts up the next one a while after the tilt ends", () => {
    const gong = up();
    gong.strike("a");
    gong.step(GONG.warn + 0.01, 15, random);
    gong.step(GONG.tip, 15, random);
    expect(gong.step(GONG.again - 1, 15, random)).toEqual([]);
    expect(gong.step(1.01, 15, random)).toEqual(["up"]);
  });

  it("moves inward when the edge falls under it", () => {
    const gong = up();
    gong.step(0.1, 11, random);
    expect(gong.pos!.x).toBeCloseTo(11 - GONG.inset);
  });

  it("looks for a clear spot again when the edge falls under it", () => {
    const gong = up();
    const drum = { pos: { x: 11 - GONG.inset, y: 0 }, radius: 1 };
    gong.step(0.1, 11, () => 0.25, [drum]);
    expect(gong.pos!.x).toBeCloseTo(0);
    expect(gong.pos!.y).toBeCloseTo(11 - GONG.inset);
  });
});
