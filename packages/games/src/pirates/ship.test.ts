import { describe, expect, it } from "vite-plus/test";
import { PIRATES, fireAngle, newShip, ramDamage, sail, startRam } from "./ship.ts";
import type { Ship } from "./ship.ts";

const DEG = Math.PI / 180;
const STEP = PIRATES.step;

function drive(ship: Ship, seconds: number, done: () => boolean = () => false): number {
  let t = 0;
  while (t < seconds - STEP / 2 && !done()) {
    sail(ship, STEP);
    t += STEP;
  }
  return t;
}

const angle = (aim: Ship["aim"], nearest: Ship["aim"] = null) =>
  fireAngle(Object.assign(newShip("a"), { aim }), nearest) / DEG;

describe("fireAngle", () => {
  it("keeps to 45° to 135° on the side it is dragged to", () => {
    expect(Math.abs(angle({ x: 1, y: 0 }))).toBeCloseTo(45);
    expect(angle({ x: 0, y: 1 })).toBeCloseTo(90);
    expect(angle({ x: -1, y: 0.01 })).toBeCloseTo(135);
    expect(angle({ x: -1, y: -0.01 })).toBeCloseTo(-135);
  });

  it("without an aim is straight out on the side of the nearest ship, or right", () => {
    expect(angle(null, { x: 0, y: -5 })).toBeCloseTo(-90);
    expect(angle(null, { x: 0, y: 5 })).toBeCloseTo(90);
    expect(angle(null)).toBeCloseTo(90);
  });

  it("turns with the ship", () => {
    const ship = Object.assign(newShip("a"), { heading: Math.PI / 2, aim: { x: -1, y: 0 } });
    expect(fireAngle(ship, null) / DEG).toBeCloseTo(180);
  });
});

it("ramDamage follows the speed", () => {
  expect([10.9, 11, 14.9, 15].map(ramDamage)).toEqual([1, 2, 2, 3]);
});

describe("sailing", () => {
  it("turns toward the stick and slides on through the turn", () => {
    const ship = newShip("a");
    ship.stick = { x: 1, y: 0 };
    drive(ship, 2);
    expect(ship.vel.x).toBeCloseTo(PIRATES.sail.speed);
    ship.stick = { x: 0, y: 1 };
    drive(ship, 0.5);
    expect(ship.heading).toBeCloseTo(Math.PI / 2);
    expect(ship.vel.x).toBeGreaterThan(1);
    drive(ship, 2);
    expect(ship.vel.x).toBeCloseTo(0);
    expect(ship.vel.y).toBeCloseTo(PIRATES.sail.speed);
  });

  it("coasts to a stop without a stick, and ignores it while stunned", () => {
    const ship = newShip("a");
    ship.vel = { x: 8, y: 0 };
    ship.stick = { x: 0, y: 1 };
    ship.stunned = 0.25;
    drive(ship, 0.24);
    expect([ship.vel.x, ship.vel.y, ship.heading]).toEqual([8, 0, 0]);
    ship.stick = { x: 0, y: 0 };
    drive(ship, 1);
    expect(Math.hypot(ship.vel.x, ship.vel.y)).toBeCloseTo(0);
  });
});

describe("the ram bar", () => {
  it("costs a quarter for a tap", () => {
    const ship = newShip("a");
    startRam(ship);
    sail(ship, STEP);
    expect(ship.ram).toBe(0.75);
  });

  it("lasts 2 s when full, getting faster to full speed", () => {
    const ship = newShip("a");
    startRam(ship);
    const lasted = drive(ship, 5, () => !ship.ramming);
    expect(Math.abs(lasted - PIRATES.ram.full)).toBeLessThanOrEqual(STEP + 1e-9);
    expect(ship.vel.x).toBeGreaterThan(17);
    expect(ship.vel.x).toBeLessThanOrEqual(PIRATES.ram.speed);
  });

  it("does not start below a quarter", () => {
    const ship = Object.assign(newShip("a"), { ram: 0.24 });
    startRam(ship);
    expect([ship.ramming, ship.ram]).toEqual([false, 0.24]);
  });

  it("refills in 6 s", () => {
    const ship = Object.assign(newShip("a"), { ram: 0 });
    drive(ship, 5.9);
    expect(ship.ram).toBeLessThan(1);
    drive(ship, 0.2);
    expect(ship.ram).toBe(1);
  });
});
