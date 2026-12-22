import { describe, expect, it } from "vite-plus/test";
import { RADIUS, inSlice, keepOff, onFloor, sliceGap, toSlice } from "./floor.ts";

const HALF = Math.SQRT1_2;

describe("the slice", () => {
  it("is the quarter to the right", () => {
    expect(
      [
        { x: 5, y: 0 },
        { x: 5, y: -4 },
        { x: 4, y: 5 },
        { x: 0, y: 0 },
        { x: -5, y: 0 },
      ].map(inSlice),
    ).toEqual([true, true, false, false, false]);
  });

  it("measures how far a spot is from it, below zero inside", () => {
    expect(sliceGap({ x: -3, y: 0 })).toBeCloseTo(3);
    expect(sliceGap({ x: 0, y: 5 })).toBeCloseTo(5 * HALF);
    expect(sliceGap({ x: 0, y: -5 })).toBeCloseTo(5 * HALF);
    expect(sliceGap({ x: 5, y: 0 })).toBeCloseTo(-5 * HALF);
  });

  it("is floor until it goes", () => {
    const spot = { x: 8, y: 0 };
    expect(onFloor(spot, false)).toBe(true);
    expect(onFloor(spot, true)).toBe(false);
    expect(onFloor({ x: -(RADIUS - 0.1), y: 0 }, true)).toBe(true);
    expect(onFloor({ x: -(RADIUS + 0.1), y: 0 }, false)).toBe(false);
    // Something 2 m round does not stand with its side over the cut or the edge.
    expect(onFloor({ x: 0, y: 2 }, true, 2)).toBe(false);
    expect(onFloor({ x: -(RADIUS - 1), y: 0 }, false, 2)).toBe(false);
  });

  it("says how far a way goes before it is over the gap", () => {
    expect(toSlice({ x: -5, y: 0 }, 0)).toBeCloseTo(5);
    expect(toSlice({ x: 3, y: 8 }, -Math.PI / 2)).toBeCloseTo(5);
    expect(toSlice({ x: -5, y: 0 }, Math.PI)).toBe(Infinity);
    expect(toSlice({ x: 0, y: 5 }, Math.PI / 2)).toBe(Infinity);
    expect(toSlice({ x: 5, y: 0 }, 1)).toBe(0);
  });

  it("puts a spot that is too near back at a distance", () => {
    for (const spot of [
      { x: 5, y: 4 },
      { x: 5, y: -4 },
      { x: -0.1, y: 0 },
      { x: 0, y: 0 },
    ]) {
      expect(sliceGap(keepOff(spot, 0.3))).toBeCloseTo(0.3);
    }
    expect(keepOff({ x: -5, y: 1 }, 0.3)).toEqual({ x: -5, y: 1 });
  });
});
