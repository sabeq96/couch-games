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

const foe = (x: number, y: number, vx = 0, vy = 0) => ({ pos: { x, y }, vel: { x: vx, y: vy } });

const angle = (aim: Ship["aim"], ...foes: Array<ReturnType<typeof foe>>) =>
  fireAngle(Object.assign(newShip("a"), { aim }), foes) / DEG;

const at = (degrees: number) => ({ x: Math.cos(degrees * DEG), y: Math.sin(degrees * DEG) });

/** How close a cork fired at `degrees` comes to a foe that sails on, m. */
function miss(degrees: number, { pos, vel }: ReturnType<typeof foe>): number {
  const { speed, range } = PIRATES.shot;
  const { x, y } = at(degrees);
  let least = Infinity;
  for (let t = 0; t < range / speed; t += STEP) {
    const flown = PIRATES.radius + speed * t;
    least = Math.min(
      least,
      Math.hypot(pos.x + vel.x * t - x * flown, pos.y + vel.y * t - y * flown),
    );
  }
  return least;
}

describe("fireAngle", () => {
  it("keeps to 30° to 150° on the side it is dragged to", () => {
    expect(Math.abs(angle({ x: 1, y: 0 }))).toBeCloseTo(30);
    expect(angle({ x: 0, y: 1 })).toBeCloseTo(90);
    expect(angle({ x: -1, y: 0.01 })).toBeCloseTo(150);
    expect(angle({ x: -1, y: -0.01 })).toBeCloseTo(-150);
  });

  it("without an aim meets the nearest ship a side can reach", () => {
    expect(angle(null, foe(0, -5), foe(0, 9))).toBeCloseTo(-90);
    expect(angle(null, foe(3, 0), foe(0, 9))).toBeCloseTo(90);
    const crossing = foe(-3, 9, 8, 0);
    expect(miss(angle(null, crossing), crossing)).toBeLessThan(0.1);
  });

  it("without an aim still fires from a side when no side can reach anyone", () => {
    expect(angle(null)).toBeCloseTo(90);
    expect(Math.abs(angle(null, foe(6, 0)))).toBeCloseTo(30);
  });

  it("bends a dragged aim only to a ship close to it", () => {
    const crossing = foe(-3, 9, 8, 0);
    const meets = angle(null, crossing);
    expect(angle(at(meets + 25), crossing)).toBeCloseTo(meets);
    expect(angle(at(meets - 25), crossing)).toBeCloseTo(meets);
    expect(angle(at(meets + 50), crossing)).toBeCloseTo(meets + 50);
    expect(angle(at(90), foe(0, PIRATES.shot.range + 3))).toBeCloseTo(90);
    // Of two, the one it points at, not the nearest.
    expect(angle(at(120), foe(3, 5), foe(-5, 9))).toBeCloseTo(Math.atan2(9, -5) / DEG);
  });

  it("turns with the ship", () => {
    const ship = Object.assign(newShip("a"), { heading: Math.PI / 2, aim: { x: -1, y: 0 } });
    expect(fireAngle(ship, []) / DEG).toBeCloseTo(180);
  });
});

it("ramDamage follows the speed", () => {
  expect([10.9, 11, 14.9, 15].map(ramDamage)).toEqual([1, 2, 2, 3]);
});

describe("sailing", () => {
  it("turns toward the stick at once, and slides only a little", () => {
    const ship = newShip("a");
    ship.stick = { x: 1, y: 0 };
    drive(ship, 2);
    expect(ship.vel.x).toBeCloseTo(PIRATES.sail.speed);
    ship.stick = { x: 0, y: 1 };
    drive(ship, 0.2);
    expect(ship.heading).toBeCloseTo(Math.PI / 2);
    expect(ship.vel.x).toBeGreaterThan(1);
    drive(ship, 0.2);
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

/** Where a ship heads after ramming to the right for 0.3 s with a foe at (x, y). */
function ramsAt(x: number, y: number): number {
  const ship = Object.assign(newShip("a"), { stick: { x: 1, y: 0 }, ramming: true });
  for (let t = 0; t < 0.3; t += STEP) {
    sail(ship, STEP, [foe(x, y)]);
  }
  return ship.heading;
}

describe("a ram", () => {
  it("turns by itself to a ship just off its course, and to no other", () => {
    expect(ramsAt(8, 2.5)).toBeGreaterThan(0.2);
    expect(ramsAt(8, -2.5)).toBeLessThan(-0.2);
    expect(ramsAt(4, 8)).toBe(0);
    expect(ramsAt(20, 2)).toBe(0);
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
