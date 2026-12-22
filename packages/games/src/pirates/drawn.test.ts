import { expect, it } from "vite-plus/test";
import { drawnAt } from "./drawn.ts";
import { PIRATES } from "./ship.ts";
import { place, started } from "./testing.ts";

const DEG = Math.PI / 180;

it("draws a ship between its last two steps", () => {
  const m = started(["a"]);
  const ship = place(m, "a", 0, 0);
  ship.vel = { x: 8, y: 0 };
  m.update(PIRATES.step);
  m.update(PIRATES.step / 2);
  const out = { x: 0, y: 0, heading: 0 };
  drawnAt(m, ship, out);
  expect(out.x).toBeCloseTo((ship.before.x + ship.pos.x) / 2);
  expect(ship.pos.x).toBeGreaterThan(ship.before.x);
});

it("turns a ship the short way round", () => {
  const m = started(["a"]);
  const ship = place(m, "a", 0, 0);
  m.update(PIRATES.step / 2);
  ship.before.heading = 179 * DEG;
  ship.heading = -179 * DEG;
  const out = { x: 0, y: 0, heading: 0 };
  drawnAt(m, ship, out);
  expect(Math.cos(out.heading)).toBeCloseTo(-1);
});
