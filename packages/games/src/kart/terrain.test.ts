import { describe, expect, it } from "vite-plus/test";
import { JUMP, KART } from "./kart.ts";
import { RAMP } from "./pose.ts";
import { HILLS, groundHeight, roadHeight, roadSlope } from "./terrain.ts";
import { FENCE, JUMPS, TRACK_BOUNDS, TRACK_LENGTH, offset } from "./track.ts";

function expectFlat(from: number, to: number): void {
  for (let a = from; a <= to; a++) {
    expect(roadHeight(a)).toBe(0);
  }
}

describe("road hills", () => {
  it("rise between 4 and 6 m, never steeper than 16 %", () => {
    for (const h of HILLS) {
      const top = roadHeight((h.from + h.to) / 2);
      expect(top).toBeGreaterThanOrEqual(4);
      expect(top).toBeLessThanOrEqual(6);
    }
    for (let a = 0; a < TRACK_LENGTH; a++) {
      expect(Math.abs(roadSlope(a))).toBeLessThan(0.16);
    }
  });

  it("leave the start, the ramps, the holes and every landing flat", () => {
    expectFlat(-20, 20);
    for (const j of JUMPS) {
      expectFlat(j.along - RAMP.length, j.along + KART.boostMax ** 2 * JUMP.airPerSpeed + 5);
    }
  });

  it("carry the ground with them across the whole width between the fences", () => {
    for (let a = 0; a < TRACK_LENGTH; a += 7) {
      for (const l of [-FENCE.offset, 0, FENCE.offset]) {
        const { pos } = offset(a, l);
        expect(groundHeight(pos.x, pos.y)).toBeCloseTo(roadHeight(a), 1);
      }
    }
  });

  it("leave no cliffs in the ground, also between neighbouring stretches of road", () => {
    const b = TRACK_BOUNDS;
    for (let x = b.minX - 60; x < b.maxX + 60; x += 5) {
      let last = groundHeight(x, b.minY - 60);
      for (let y = b.minY - 59; y < b.maxY + 60; y++) {
        const h = groundHeight(x, y);
        expect(Math.abs(h - last)).toBeLessThan(0.9);
        last = h;
      }
    }
  });
});
