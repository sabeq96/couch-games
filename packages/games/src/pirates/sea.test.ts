import { describe, expect, it } from "vite-plus/test";
import { LAYOUTS, SEA, bounce } from "./sea.ts";
import { newShip } from "./ship.ts";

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
