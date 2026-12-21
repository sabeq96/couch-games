import { describe, expect, it } from "vite-plus/test";
import { KART, driveKart, newKart } from "./kart.ts";
import type { Kart } from "./kart.ts";

const DT = 1 / 60;

function run(k: Kart, seconds: number, offRoad = false): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    driveKart(k, DT, offRoad);
  }
}

function kartAt(speed: number): Kart {
  const k = newKart("a", { x: 0, y: 0 }, 0);
  k.speed = speed;
  return k;
}

describe("driveKart speed", () => {
  it("accelerates with gas and caps at maxSpeed", () => {
    const k = kartAt(0);
    k.controls.gas = true;
    driveKart(k, 0.1, false);
    expect(k.speed).toBeCloseTo(KART.accel * 0.1);
    expect(k.pos.x).toBeGreaterThan(0);
    run(k, 5);
    expect(k.speed).toBe(KART.maxSpeed);
  });

  it("coasts to exactly 0 without input, never negative", () => {
    const k = kartAt(5);
    run(k, 2);
    expect(k.speed).toBe(0);
  });

  it("brakes then reverses, capped at -reverseMax", () => {
    const k = kartAt(10);
    k.controls.brake = true;
    driveKart(k, 0.1, false);
    expect(k.speed).toBeCloseTo(10 - KART.brake * 0.1);
    run(k, 3);
    expect(k.speed).toBe(-KART.reverseMax);
  });

  it("caps at offRoadMax off the road", () => {
    const k = kartAt(KART.maxSpeed);
    k.controls.gas = true;
    run(k, 3, true);
    expect(k.speed).toBe(KART.offRoadMax);
  });

  it("boost allows more than maxSpeed, up to boostMax", () => {
    const k = kartAt(KART.maxSpeed);
    k.controls.gas = true;
    k.boost = 10;
    run(k, 1);
    expect(k.speed).toBeGreaterThan(KART.maxSpeed);
    run(k, 3);
    expect(k.speed).toBe(KART.boostMax);
  });
});

describe("driveKart steering", () => {
  it("ignores tilt inside the dead zone", () => {
    const k = kartAt(10);
    k.controls.tilt = 0.05;
    driveKart(k, 0.1, false);
    expect(k.heading).toBe(0);
  });

  it("tilt 1 at speed 10 increases heading", () => {
    const k = kartAt(10);
    k.controls.tilt = 1;
    driveKart(k, 0.1, false);
    expect(k.heading).toBeGreaterThan(0);
  });

  it("does not turn at speed 0", () => {
    const k = kartAt(0);
    k.controls.tilt = 1;
    driveKart(k, 0.1, false);
    expect(k.heading).toBe(0);
  });

  it("reversing with tilt 1 decreases heading", () => {
    const k = kartAt(-5);
    k.controls.tilt = 1;
    driveKart(k, 0.1, false);
    expect(k.heading).toBeLessThan(0);
  });

  it("turns slower at top speed", () => {
    const fast = kartAt(KART.maxSpeed);
    const slow = kartAt(6);
    for (const k of [fast, slow]) {
      k.controls.tilt = 1;
      driveKart(k, DT, false);
    }
    // Heading change per second at each speed.
    expect(fast.heading / DT).toBeGreaterThan(0);
    expect(fast.heading / DT).toBeLessThan(slow.heading / DT);
  });
});

describe("driveKart effects", () => {
  it("spin ignores gas and slows the kart", () => {
    const k = kartAt(20);
    k.controls.gas = true;
    k.controls.tilt = 1;
    k.spin = 0.5;
    driveKart(k, 0.1, false);
    expect(k.speed).toBeCloseTo(20 - KART.spinDrag * 0.1);
    expect(k.heading).toBe(0);
    expect(k.spin).toBeCloseTo(0.4);
  });

  it("timers count down and stop at 0", () => {
    const k = kartAt(0);
    k.spin = 0.05;
    k.boost = 0.05;
    k.shield = 0.05;
    driveKart(k, 0.1, false);
    expect(k.spin).toBe(0);
    expect(k.boost).toBe(0);
    expect(k.shield).toBe(0);
  });

  it("push moves the kart and decays", () => {
    const k = kartAt(0);
    k.push = { x: 10, y: 0 };
    driveKart(k, 0.1, false);
    expect(k.pos.x).toBeGreaterThan(0);
    expect(k.push.x).toBeLessThan(10);
    expect(k.push.x).toBeGreaterThan(0);
    run(k, 3);
    expect(Math.abs(k.push.x)).toBeLessThan(0.01);
  });
});

describe("driveKart in the air", () => {
  it("keeps speed and heading, still moves, and counts air down", () => {
    const k = kartAt(20);
    k.air = 0.5;
    k.controls = { tilt: 1, gas: true, brake: false };
    run(k, 0.25);
    expect(k.speed).toBe(20);
    expect(k.heading).toBe(0);
    expect(k.pos.x).toBeCloseTo(5, 5);
    expect(k.air).toBeCloseTo(0.25, 5);
  });
});
