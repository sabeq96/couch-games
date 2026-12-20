import { describe, expect, it } from "vite-plus/test";
import {
  BOX_ROWS,
  CHECKPOINTS,
  SCENERY,
  TRACK,
  TRACK_LENGTH,
  checkpointOf,
  gridSlots,
  locate,
  onRoad,
  pointAt,
} from "./track.ts";
import type { Vec2 } from "./track.ts";

// A point `dist` metres to the right of the centre line at `along`.
function rightOf(along: number, dist: number): Vec2 {
  const { pos, heading } = pointAt(along);
  const h = heading + Math.PI / 2;
  return { x: pos.x + Math.cos(h) * dist, y: pos.y + Math.sin(h) * dist };
}

describe("track centre line", () => {
  it("starts at the first control point heading east", () => {
    const { pos, heading } = pointAt(0);
    expect(Math.hypot(pos.x - 0, pos.y + 60)).toBeLessThan(0.5);
    expect(Math.abs(heading)).toBeLessThan(0.2);
  });

  it("locate inverts pointAt", () => {
    for (const a of [0, 0.25 * TRACK_LENGTH, 0.5 * TRACK_LENGTH, 0.9 * TRACK_LENGTH]) {
      const { along, lateral } = locate(pointAt(a).pos);
      expect(Math.abs(along - a)).toBeLessThan(1);
      expect(Math.abs(lateral)).toBeLessThan(0.1);
    }
  });

  it("measures lateral offset to the right of travel as positive", () => {
    for (const a of [0.1 * TRACK_LENGTH, 0.6 * TRACK_LENGTH]) {
      const five = rightOf(a, 5);
      expect(locate(five).lateral).toBeCloseTo(5, 0);
      expect(onRoad(five)).toBe(true);
      expect(onRoad(rightOf(a, 10))).toBe(false);
    }
  });

  it("splits the lap into checkpoints", () => {
    expect(checkpointOf(0)).toBe(0);
    expect(checkpointOf(TRACK_LENGTH - 0.01)).toBe(CHECKPOINTS - 1);
  });

  it("road never touches itself", () => {
    const step = 2;
    const samples: Array<{ along: number; pos: Vec2 }> = [];
    for (let a = 0; a < TRACK_LENGTH; a += step) {
      samples.push({ along: a, pos: pointAt(a).pos });
    }
    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const gap = samples[j].along - samples[i].along;
        if (Math.min(gap, TRACK_LENGTH - gap) <= 40) {
          continue;
        }
        const d = Math.hypot(
          samples[i].pos.x - samples[j].pos.x,
          samples[i].pos.y - samples[j].pos.y,
        );
        expect(d).toBeGreaterThanOrEqual(TRACK.width + 4);
      }
    }
  });
});

describe("grid, boxes and scenery", () => {
  it("places four distinct grid slots on the road behind the line", () => {
    const slots = gridSlots(4);
    expect(slots).toHaveLength(4);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      expect(onRoad(s.pos)).toBe(true);
      expect(checkpointOf(locate(s.pos).along)).toBe(CHECKPOINTS - 1);
      for (let j = i + 1; j < slots.length; j++) {
        const o = slots[j];
        expect(Math.hypot(s.pos.x - o.pos.x, s.pos.y - o.pos.y)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("has three rows of four boxes, all on the road", () => {
    expect(BOX_ROWS).toHaveLength(12);
    for (const b of BOX_ROWS) {
      expect(onRoad(b)).toBe(true);
    }
  });

  it("keeps scenery clear of the road", () => {
    expect(SCENERY.length).toBeGreaterThan(0);
    for (const o of SCENERY) {
      expect(Math.abs(locate(o.pos).lateral)).toBeGreaterThanOrEqual(TRACK.width / 2 + 4);
    }
  });
});
