import { expect, it } from "vite-plus/test";
import { chestAt, drawnAt, shotEnd } from "./drawn.ts";
import { LAYOUTS } from "./sea.ts";
import { PIRATES } from "./ship.ts";
import { place, started } from "./testing.ts";

const DEG = Math.PI / 180;

it("draws a ship between its last two steps", () => {
  const m = started(["a"]);
  const ship = place(m, "a", 0, 0);
  ship.vel = { x: 8, y: 0 };
  m.update(PIRATES.step);
  m.update(PIRATES.step / 2);
  const out = { x: 0, y: 0, heading: 0, height: 0 };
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
  const out = { x: 0, y: 0, heading: 0, height: 0 };
  drawnAt(m, ship, out);
  expect(Math.cos(out.heading)).toBeCloseTo(-1);
});

it("draws held chests stacked on the ship, and scattered ones hopping to where they land", () => {
  const m = started(["a"]);
  place(m, "a", 0, -6);
  const at = { x: 0, y: 0, heading: 0, height: 0 };
  const held = m.chests.map((chest) => {
    chest.holder = "a";
    return chest;
  });
  m.update(PIRATES.step);
  const stacked = held.map((chest) => {
    chestAt(m, chest, at);
    expect([at.x, at.y]).toEqual([0, -6]);
    return at.height;
  });
  expect(stacked[0]).toBeGreaterThan(stacked[1]);
  expect(stacked[1]).toBeGreaterThan(stacked[2]);

  const [chest] = m.chests;
  Object.assign(chest, {
    holder: null,
    from: { x: 0, y: 0 },
    pos: { x: 10, y: 0 },
    landing: PIRATES.land / 2,
  });
  chestAt(m, chest, at);
  expect(at.x).toBeCloseTo(5);
  expect(at.height).toBeGreaterThan(3);
  chest.landing = 0;
  chestAt(m, chest, at);
  expect([at.x, at.height]).toEqual([10, 0]);
});

it("draws a ship over the whale up in the air", () => {
  const m = started(["a"]);
  const at = { x: 0, y: 0, heading: 0, height: 0 };
  const ship = place(m, "a", 0, 0);
  drawnAt(m, ship, at);
  expect(at.height).toBe(0);
  ship.air = PIRATES.whale.air / 2;
  drawnAt(m, ship, at);
  expect(at.height).toBeGreaterThan(2);
});

it("ends the aim at the first ship or island in the way, else at full range", () => {
  const m = started(["a", "b"]);
  const { range, radius } = PIRATES.shot;
  const a = place(m, "a", 0, 0);
  const b = place(m, "b", 8, 0);
  const end = shotEnd(m, a, 0);
  expect(end.ship).toBe(b);
  expect(end.far).toBeCloseTo(8 - 2 * PIRATES.radius - radius);
  expect(shotEnd(m, a, Math.PI)).toEqual({ far: range, ship: null });

  b.sunk = 1;
  expect(shotEnd(m, a, 0).ship).toBeNull();
  const [island] = LAYOUTS.tropic.islands;
  place(m, "a", island.pos.x + island.radius + 5, island.pos.y);
  expect(shotEnd(m, a, Math.PI).far).toBeCloseTo(5 - PIRATES.radius - radius);
});
