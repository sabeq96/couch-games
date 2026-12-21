import { describe, expect, it } from "vite-plus/test";
import { JUMP, KART, newKart } from "./kart.ts";
import type { Kart } from "./kart.ts";
import { PIT_DEPTH, RAMP, kartPose } from "./pose.ts";
import { JUMPS } from "./track.ts";

const JUMP0 = JUMPS[0];

function flying(speed: number, progress: number): Kart {
  const k = newKart("a", { x: 0, y: 0 }, 0);
  k.speed = speed;
  k.air = speed * JUMP.airPerSpeed * (1 - progress);
  return k;
}

describe("kartPose", () => {
  it("sits on the road away from jumps", () => {
    expect(kartPose(newKart("a", { x: 0, y: 0 }, 0), JUMP0.along - 30)).toEqual({
      lift: 0,
      pitch: 0,
      ahead: 0,
    });
  });

  it("rides up the ramp surface, nose up", () => {
    const k = newKart("a", { x: 0, y: 0 }, 0);
    const half = kartPose(k, JUMP0.along - RAMP.length / 2);
    expect(half.lift).toBeCloseTo(RAMP.height / 4);
    expect(half.pitch).toBeGreaterThan(0);
    expect(kartPose(k, JUMP0.along).pitch).toBeGreaterThan(half.pitch);
    expect(kartPose(k, JUMP0.along).lift).toBeCloseTo(RAMP.height);
  });

  it("starts the flight at the lip height, rises above it, and lands at road height", () => {
    expect(kartPose(flying(KART.maxSpeed, 0), JUMP0.along).lift).toBeCloseTo(RAMP.height);
    const mid = kartPose(flying(KART.maxSpeed, 0.5), JUMP0.along + 10);
    expect(mid.lift).toBeGreaterThan(RAMP.height + 1);
    expect(mid.lift).toBeLessThanOrEqual(8 + RAMP.height);
    expect(kartPose(flying(KART.maxSpeed, 1 - 1e-9), JUMP0.along + 20).lift).toBeCloseTo(0);
  });

  it("pitches the nose up on the way up and down on the way down", () => {
    expect(kartPose(flying(KART.maxSpeed, 0.1), JUMP0.along).pitch).toBeGreaterThan(0);
    expect(kartPose(flying(KART.maxSpeed, 0.9), JUMP0.along).pitch).toBeLessThan(0);
  });

  it("flies higher when faster", () => {
    const slow = kartPose(flying(KART.maxSpeed / 2, 0.5), JUMP0.along).lift;
    const fast = kartPose(flying(KART.maxSpeed, 0.5), JUMP0.along).lift;
    expect(fast).toBeGreaterThan(slow);
  });

  it("drops into the pit over the fall, nose down, staying inside the hole", () => {
    const k = newKart("a", { x: 0, y: 0 }, 0);
    const along = JUMP0.along + 1;
    k.fall = JUMP.fallTime;
    expect(kartPose(k, along).lift).toBeCloseTo(0);
    k.fall = JUMP.fallTime / 2;
    const half = kartPose(k, along);
    k.fall = 1e-9;
    const end = kartPose(k, along);
    expect(half.lift).toBeLessThan(0);
    expect(end.lift).toBeLessThan(half.lift);
    expect(end.lift).toBeGreaterThanOrEqual(-PIT_DEPTH);
    expect(end.pitch).toBeLessThan(0);
    expect(along + end.ahead).toBeLessThan(JUMP0.along + JUMP0.gap);
  });
});
