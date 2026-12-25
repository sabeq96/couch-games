import { describe, expect, it } from "vite-plus/test";
import {
  BRAKE,
  DRIFT,
  HELP,
  KART,
  driveKart,
  helpedTurn,
  newKart,
  straighten,
  turnRate,
} from "./kart.ts";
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
    expect(k.speed).toBeCloseTo(10 - BRAKE.slow * 0.1);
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
  it("ignores a stick barely pushed, inside the dead zone", () => {
    const k = kartAt(10);
    k.controls.steer = 0.05;
    driveKart(k, 0.1, false);
    expect(k.heading).toBe(0);
  });

  it("steer 1 at speed 10 increases heading", () => {
    const k = kartAt(10);
    k.controls.steer = 1;
    driveKart(k, 0.1, false);
    expect(k.heading).toBeGreaterThan(0);
  });

  it("does not turn at speed 0", () => {
    const k = kartAt(0);
    k.controls.steer = 1;
    driveKart(k, 0.1, false);
    expect(k.heading).toBe(0);
  });

  it("reversing with steer 1 decreases heading", () => {
    const k = kartAt(-5);
    k.controls.steer = 1;
    driveKart(k, 0.1, false);
    expect(k.heading).toBeLessThan(0);
  });

  it("turns slower at top speed", () => {
    const fast = kartAt(KART.maxSpeed);
    const slow = kartAt(6);
    for (const k of [fast, slow]) {
      k.controls.steer = 1;
      driveKart(k, DT, false);
    }
    // Heading change per second at each speed.
    expect(fast.heading / DT).toBeGreaterThan(0);
    expect(fast.heading / DT).toBeLessThan(slow.heading / DT);
  });
});

/** A kart at speed with the gas held, the stick at `steer` and maybe the brake, after `seconds`. */
function turning(steer: number, brake = false, speed = KART.maxSpeed, seconds = 0.3): Kart {
  const k = kartAt(speed);
  k.controls = { steer, gas: true, brake };
  run(k, seconds);
  return k;
}

describe("driveKart answering the stick", () => {
  it("goes where it is steered from the first moment, and stops turning when let go", () => {
    const k = turning(1, false, KART.maxSpeed, 0.1);
    const course = () => {
      const before = { ...k.pos };
      driveKart(k, DT, false);
      return Math.atan2(k.pos.y - before.y, k.pos.x - before.x);
    };
    expect(course()).toBeGreaterThan(0.1);
    k.controls.steer = 0;
    const straight = course();
    run(k, 0.5);
    expect(course()).toBeCloseTo(straight);
  });

  it("never drifts by the stick alone, however far it is pushed", () => {
    const k = turning(1, false, KART.maxSpeed, 2);
    expect(k.drift).toBe(0);
    expect(k.slip).toBe(0);
    expect(k.speed).toBe(KART.maxSpeed);
  });
});

describe("driveKart drifting", () => {
  it("drifts to the side of the stick while the brake is held at speed", () => {
    expect(turning(1, true).drift).toBe(1);
    expect(turning(-1, true).drift).toBe(-1);
    expect(turning(1, true, DRIFT.speed - 6, DT).drift).toBe(0);
    expect(turning(0, true).drift).toBe(0);
  });

  it("ends when the brake is let go, and straightens its nose", () => {
    const k = turning(1, true);
    k.controls.brake = false;
    driveKart(k, DT, false);
    expect(k.drift).toBe(0);
    run(k, 0.3);
    expect(k.slip).toBe(0);
  });

  it("turns harder than gripping would, and points further in than it goes", () => {
    const k = turning(1, true);
    const before = { ...k.pos };
    const heading = k.heading;
    const speed = k.speed - DRIFT.slow * DT;
    driveKart(k, DT, false);
    expect(k.heading - heading).toBeCloseTo(turnRate(speed) * DRIFT.turn * DT);
    expect(k.slip).toBeCloseTo(DRIFT.slip);
    expect(Math.atan2(k.pos.y - before.y, k.pos.x - before.x)).toBeCloseTo(k.heading);
  });

  it("costs little speed with the gas held, more without", () => {
    const seconds = 0.3;
    expect(turning(1, true).speed).toBeCloseTo(KART.maxSpeed - DRIFT.slow * seconds, 0);
    const k = kartAt(KART.maxSpeed);
    k.controls = { steer: 1, gas: false, brake: true };
    run(k, seconds);
    expect(k.speed).toBeCloseTo(KART.maxSpeed - BRAKE.slow * seconds);
  });

  it("stops when spun out", () => {
    const k = turning(1, true);
    k.spin = 1;
    run(k, 0.3);
    expect(k.drift).toBe(0);
    expect(k.slip).toBe(0);
  });
});

describe("help for a player's hands", () => {
  it("straightens a kart along the road once the stick is let go, not one far off it", () => {
    const k = kartAt(20);
    for (let i = 0; i < 60; i++) {
      straighten(k, 0.4, DT);
    }
    expect(k.heading).toBeCloseTo(0.4);
    straighten(k, 0.4 + HELP.within + 0.1, DT);
    expect(k.heading).toBeCloseTo(0.4);
  });

  it("leaves a steered kart alone", () => {
    const k = kartAt(20);
    k.controls.steer = 0.5;
    straighten(k, 0.4, DT);
    expect(k.heading).toBe(0);
  });

  it("softens only steering further off the road", () => {
    const k = kartAt(20);
    k.controls.steer = 1;
    expect(helpedTurn(k, 0)).toBe(1);
    k.heading = HELP.wide + 0.1;
    expect(helpedTurn(k, 0)).toBe(HELP.share);
    k.controls.steer = -1;
    expect(helpedTurn(k, 0)).toBe(1);
  });
});

describe("driveKart effects", () => {
  it("spin ignores gas and slows the kart", () => {
    const k = kartAt(20);
    k.controls.gas = true;
    k.controls.steer = 1;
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
    k.controls = { steer: 1, gas: true, brake: false };
    run(k, 0.25);
    expect(k.speed).toBe(20);
    expect(k.heading).toBe(0);
    expect(k.pos.x).toBeCloseTo(5, 5);
    expect(k.air).toBeCloseTo(0.25, 5);
  });
});
