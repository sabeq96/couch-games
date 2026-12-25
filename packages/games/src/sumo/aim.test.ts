import { describe, expect, it } from "vite-plus/test";
import { aimed } from "./aim.ts";
import { SUMO } from "./sumo.ts";

const HERE = { x: 0, y: 0 };
const at = (angle: number, distance = 6) => ({
  pos: { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
});

/** How far off the middle of someone `distance` m away a roll may be to still go at him, rad. */
const edge = (distance: number) => SUMO.assist.angle + Math.atan2(2 * SUMO.radius, distance);

describe("aim", () => {
  it("goes straight on with nothing near its way", () => {
    expect(aimed(HERE, 0.3, 14, [], [])).toBe(0.3);
    expect(aimed(HERE, 0, 14, [at(edge(6) + 0.05)], [])).toBe(0);
    expect(aimed(HERE, 0, 14, [at(0.2, SUMO.assist.reach + 0.1)], [])).toBe(0);
  });

  it("goes at one it would only just miss, from further aside the closer he is", () => {
    for (const distance of [3, 8]) {
      const off = edge(distance) - 0.05;
      expect(aimed(HERE, 0, 14, [at(off, distance)], [])).toBeCloseTo(off);
    }
    expect(edge(3)).toBeGreaterThan(edge(8));
  });

  it("takes whoever it misses by the least, not the nearest", () => {
    expect(aimed(HERE, 0, 14, [at(-1.2, 3), at(0.3, 8)], [])).toBeCloseTo(0.3);
  });

  it("aims ahead of one who walks", () => {
    const walker = { pos: { x: 7, y: 0 }, vel: { x: 0, y: 4 } };
    expect(aimed(HERE, 0, 14, [walker], [])).toBeCloseTo(Math.atan2(2, 7));
  });

  it("leaves out whoever stands behind a mushroom", () => {
    const mushroom = { pos: { x: 3, y: 0 }, radius: SUMO.mushroom.radius };
    expect(aimed(HERE, 0.6, 14, [at(0)], [mushroom])).toBe(0.6);
  });

  it("lets a roll square into a mushroom go there, to bounce", () => {
    const mushroom = { pos: { x: 4, y: 0 }, radius: SUMO.mushroom.radius };
    expect(aimed(HERE, 0.1, 14, [at(1)], [mushroom])).toBe(0.1);
    expect(aimed(HERE, 0.4, 14, [at(1)], [mushroom])).toBeCloseTo(1);
  });
});
