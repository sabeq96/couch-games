import { describe, expect, it } from "vite-plus/test";
import { LAYOUTS, mushroomsAt, findSpot, pickLayout, startPose } from "./arena.ts";
import { RADIUS } from "./floor.ts";
import { SUMO } from "./sumo.ts";

const TIMES = [0, 1.3, 5, 11.7, 26, 40];
const extent = (d: { pos: { x: number; y: number }; radius: number }) =>
  Math.hypot(d.pos.x, d.pos.y) + d.radius;

const onLeft = (p: { x: number }) => p.x < 0;

describe("mushroomsAt", () => {
  it.each(LAYOUTS)("%s: no mushroom hangs over the edge", (layout) => {
    for (const time of TIMES) {
      for (const d of mushroomsAt(layout, time)) {
        expect(extent(d)).toBeLessThan(RADIUS);
      }
    }
  });

  it.each(LAYOUTS)("%s: a wrestler fits between any two mushrooms", (layout) => {
    const mushrooms = mushroomsAt(layout, 0);
    mushrooms.forEach((a, i) => {
      for (const b of mushrooms.slice(i + 1)) {
        const gap = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y) - a.radius - b.radius;
        expect(gap).toBeGreaterThan(2 * SUMO.radius);
      }
    });
  });

  it.each(LAYOUTS)("%s: leaves every start position free, for 1 to 6 wrestlers", (layout) => {
    for (let count = 1; count <= 6; count++) {
      for (let seat = 0; seat < count; seat++) {
        const { pos } = startPose(seat, count);
        for (const d of mushroomsAt(layout, 0)) {
          const distance = Math.hypot(d.pos.x - pos.x, d.pos.y - pos.y);
          expect(distance).toBeGreaterThan(d.radius + SUMO.radius);
        }
      }
    }
  });

  it("turns only the carousel, about the centre", () => {
    for (const layout of LAYOUTS) {
      const before = mushroomsAt(layout, 0);
      const after = mushroomsAt(layout, 2);
      if (layout === "carousel") {
        after.forEach((d, i) => {
          expect(d.pos).not.toEqual(before[i].pos);
          expect(extent(d)).toBeCloseTo(extent(before[i]));
        });
      } else {
        expect(after).toEqual(before);
      }
    }
  });

  it("makes every layout differ clearly from the others", () => {
    // Some mushroom of one layout has no mushroom of the other within a wrestler's width.
    LAYOUTS.forEach((a, i) => {
      for (const b of LAYOUTS.slice(i + 1)) {
        const alone = (from: typeof a, to: typeof a) =>
          mushroomsAt(from, 0).some((d) =>
            mushroomsAt(to, 0).every(
              (e) => Math.hypot(d.pos.x - e.pos.x, d.pos.y - e.pos.y) > 2 * SUMO.radius,
            ),
          );
        expect(alone(a, b) || alone(b, a), `${a} and ${b}`).toBe(true);
      }
    });
  });
});

describe("pickLayout", () => {
  it("never repeats the last layout and can pick every other one", () => {
    for (const last of [null, ...LAYOUTS]) {
      const picked = new Set(
        Array.from({ length: 100 }, (_, i) => pickLayout(() => i / 100, last)),
      );
      expect([...picked].sort()).toEqual(LAYOUTS.filter((l) => l !== last).sort());
    }
  });
});

const sequence = (values: Array<number>) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("free spots", () => {
  it("are inside the radius and clear of what is taken", () => {
    const taken = [{ pos: { x: 0, y: 0 }, gap: 3 }];
    const spot = findSpot(sequence([0.1, 0.01, 0.3, 0.64]), 8, taken)!;
    expect(Math.hypot(spot.x, spot.y)).toBeLessThanOrEqual(8);
    expect(Math.hypot(spot.x, spot.y)).toBeGreaterThan(3);
  });

  it("are only where allowed", () => {
    const spot = findSpot(sequence([0.0, 0.5, 0.5, 0.5]), 8, [], onLeft)!;
    expect(spot.x).toBeLessThan(0);
  });

  it("are none when there is no room", () => {
    expect(findSpot(() => 0.5, 2, [{ pos: { x: 0, y: 0 }, gap: 5 }])).toBeNull();
  });
});
