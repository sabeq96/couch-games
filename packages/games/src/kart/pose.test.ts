import { describe, expect, it } from "vite-plus/test";
import { JUMP, KART, newKart } from "./kart.ts";
import type { Kart } from "./kart.ts";
import { RAMP, kartPose } from "./pose.ts";
import { boardHeight } from "./terrain.ts";
import { KICKERS, SHORTCUT } from "./track.ts";

const LIP = KICKERS[0];
const HOLE = SHORTCUT.jump.lip;

/** A kart on the road at `along`, or `cut` m along the board. */
function at(along: number, cut: number | null = null): Kart {
  const k = newKart("a", { x: 0, y: 0 }, 0);
  Object.assign(k, { along, cut });
  return k;
}

function flying(speed: number, progress: number): Kart {
  const k = at(LIP + 10);
  k.speed = speed;
  k.flight = speed * JUMP.airPerSpeed;
  k.air = k.flight * (1 - progress);
  return k;
}

describe("kartPose", () => {
  it("sits on the road away from jumps", () => {
    expect(kartPose(at(LIP - 30))).toEqual({ lift: 0, pitch: 0, ahead: 0 });
  });

  it("rides up the ramp surface, nose up, on the road and on the board", () => {
    for (const on of [(d: number) => at(LIP + d), (d: number) => at(0, HOLE + d)]) {
      const half = kartPose(on(-RAMP.length / 2));
      expect(half.lift).toBeCloseTo(RAMP.height / 4);
      expect(half.pitch).toBeGreaterThan(0);
      expect(kartPose(on(0)).pitch).toBeGreaterThan(half.pitch);
      expect(kartPose(on(0)).lift).toBeCloseTo(RAMP.height);
    }
  });

  it("starts the flight at the lip height, rises above it, and lands at road height", () => {
    expect(kartPose(flying(KART.maxSpeed, 0)).lift).toBeCloseTo(RAMP.height);
    const mid = kartPose(flying(KART.maxSpeed, 0.5));
    expect(mid.lift).toBeGreaterThan(RAMP.height + 1);
    expect(mid.lift).toBeLessThanOrEqual(8 + RAMP.height);
    expect(kartPose(flying(KART.maxSpeed, 1 - 1e-9)).lift).toBeCloseTo(0);
  });

  it("pitches the nose up on the way up and down on the way down", () => {
    expect(kartPose(flying(KART.maxSpeed, 0.1)).pitch).toBeGreaterThan(0);
    expect(kartPose(flying(KART.maxSpeed, 0.9)).pitch).toBeLessThan(0);
  });

  it("flies higher when faster", () => {
    const slow = kartPose(flying(KART.maxSpeed / 2, 0.5)).lift;
    const fast = kartPose(flying(KART.maxSpeed, 0.5)).lift;
    expect(fast).toBeGreaterThan(slow);
  });

  it("drops into the water over the fall, nose down", () => {
    const k = at(0, HOLE + 5);
    k.fall = JUMP.fallTime;
    expect(kartPose(k).lift).toBeCloseTo(0);
    k.fall = JUMP.fallTime / 2;
    const half = kartPose(k);
    k.fall = 1e-9;
    const end = kartPose(k);
    expect(half.lift).toBeLessThan(0);
    expect(end.lift).toBeLessThan(half.lift);
    // Below the lawn: the board's own height is gone too.
    expect(boardHeight(k.cut!) + end.lift).toBeLessThan(-1);
    expect(end.pitch).toBeLessThan(0);
    expect(HOLE + 5 + end.ahead).toBeLessThan(HOLE + SHORTCUT.jump.gap);
  });
});
