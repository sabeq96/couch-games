import { describe, expect, it } from "vite-plus/test";
import { LAYOUTS, SEA, bounce, currentAt } from "./sea.ts";
import { PIRATES, newShip } from "./ship.ts";

describe("bounce", () => {
  it("mirrors velocity and heading, and keeps the ram", () => {
    const ship = newShip("a");
    ship.vel = { x: 10, y: 5 };
    ship.heading = Math.atan2(5, 10);
    ship.ramming = true;
    bounce(ship, -1, 0);
    expect(ship.vel.x).toBeCloseTo(-9);
    expect(ship.vel.y).toBeCloseTo(4.5);
    expect(Math.cos(ship.heading)).toBeCloseTo(-10 / Math.hypot(10, 5));
    expect(Math.sin(ship.heading)).toBeCloseTo(5 / Math.hypot(10, 5));
    expect(ship.ramming).toBe(true);
  });

  it("only stops a slow ship at the wall", () => {
    const ship = newShip("a");
    ship.vel = { x: 2.9, y: 5 };
    bounce(ship, -1, 0);
    expect(ship.vel.x).toBeCloseTo(0);
    expect(ship.vel.y).toBe(5);
    expect(ship.heading).toBe(0);
  });

  it("does not turn a ship that hits the wall backwards", () => {
    const ship = newShip("a");
    ship.vel = { x: -10, y: 0 };
    bounce(ship, 1, 0);
    expect(ship.vel.x).toBeCloseTo(9);
    expect(ship.heading).toBe(0);
  });
});

it.each(Object.entries(LAYOUTS))("%s leaves room between its islands", (_id, { islands }) => {
  expect(islands.length).toBeGreaterThanOrEqual(5);
  expect(islands.length).toBeLessThanOrEqual(6);
  islands.forEach(({ pos, radius }, i) => {
    expect(radius).toBeGreaterThanOrEqual(1.5);
    expect(radius).toBeLessThanOrEqual(3.5);
    expect(Math.hypot(pos.x, pos.y) - radius).toBeGreaterThanOrEqual(6);
    expect(SEA.width / 2 - Math.abs(pos.x) - radius).toBeGreaterThanOrEqual(4.5);
    expect(SEA.height / 2 - Math.abs(pos.y) - radius).toBeGreaterThanOrEqual(4.5);
    for (const other of islands.slice(i + 1)) {
      const apart = Math.hypot(other.pos.x - pos.x, other.pos.y - pos.y);
      expect(apart - radius - other.radius).toBeGreaterThanOrEqual(4.5);
    }
  });
});

it.each(Object.entries(LAYOUTS))(
  "%s has a current from edge to edge, clear of its islands",
  (_id, layout) => {
    const { points, width } = layout.current;
    for (const end of [points[0], points.at(-1)!]) {
      const atEdge = Math.abs(end.x) === SEA.width / 2 || Math.abs(end.y) === SEA.height / 2;
      expect(atEdge).toBe(true);
    }
    for (const [i, a] of points.slice(0, -1).entries()) {
      const b = points[i + 1];
      for (let k = 0; k <= 1; k += 0.1) {
        const at = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        const flow = currentAt(layout, at);
        expect(Math.hypot(flow.x, flow.y)).toBeCloseTo(PIRATES.current.speed);
        for (const { pos, radius } of layout.islands) {
          const gap = Math.hypot(at.x - pos.x, at.y - pos.y) - radius - width / 2;
          expect(gap).toBeGreaterThan(-0.5);
        }
      }
    }
    expect(currentAt(layout, { x: -27, y: 14 })).toEqual({ x: 0, y: 0 });
  },
);
