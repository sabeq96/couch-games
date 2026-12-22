import { describe, expect, it } from "vite-plus/test";
import { BALL, clearingTime, landing, launch, stepBall } from "./ball.ts";
import type { Ball, Vec3 } from "./ball.ts";
import { COURT, isIn, sideOf } from "./court.ts";

const DT = 1 / 120;
const tape = COURT.netHeight + BALL.radius;

function ball(pos: Vec3, vel: Vec3, gravity = BALL.gravity, drift = 0): Ball {
  return { pos, vel, gravity, drift };
}

interface Flight {
  time: number;
  net: boolean;
}

/** Steps until the sand; reports when it got there and whether the net was in the way. */
function fly(b: Ball, seconds = 10): Flight {
  let net = false;
  for (let i = 1; i <= seconds / DT; i++) {
    const hit = stepBall(b, DT);
    net ||= hit === "net";
    if (hit === "sand") {
      return { time: i * DT, net };
    }
  }
  throw new Error("never reached the sand");
}

describe("court", () => {
  it("counts the lines as in", () => {
    expect(isIn(COURT.halfLength, COURT.halfWidth)).toBe(true);
    expect(isIn(-COURT.halfLength, -COURT.halfWidth)).toBe(true);
    expect(isIn(COURT.halfLength + 0.01, 0)).toBe(false);
    expect(isIn(0, -COURT.halfWidth - 0.01)).toBe(false);
  });

  it("has the left team at negative x", () => {
    expect(sideOf(-1)).toBe("left");
    expect(sideOf(1)).toBe("right");
  });
});

describe("launch", () => {
  it.each([1, 0.55, 1.7])("lands on the target at %s x gravity", (factor) => {
    const gravity = BALL.gravity * factor;
    const from = { x: -5, y: 1.5, z: 1 };
    const to = { x: 6, z: -3 };
    const b = ball({ ...from }, launch(from, to, 1.8, gravity), gravity);
    const { net } = fly(b);
    expect(net).toBe(false);
    expect(Math.hypot(b.pos.x - to.x, b.pos.z - to.z)).toBeLessThan(0.05);
  });
});

describe("landing", () => {
  it.each([
    ["a clean flight", -5, 7, 6, 0],
    ["a drifting flight", -5, 7, 6, 2],
    ["a flight into the net", -3, 8, 1, 0],
    ["a drifting flight into the net", -3, 8, 1, -2],
  ])("matches where stepping ends for %s", (_name, x, vx, vy, drift) => {
    const b = ball({ x, y: 2, z: 0.5 }, { x: vx, y: vy, z: 1 }, BALL.gravity, drift);
    const predicted = landing(b);
    expect(b.pos).toEqual({ x, y: 2, z: 0.5 });
    const { time } = fly(b);
    expect(predicted.x).toBeCloseTo(b.pos.x, 6);
    expect(predicted.z).toBeCloseTo(b.pos.z, 6);
    expect(Math.abs(predicted.time - time)).toBeLessThanOrEqual(DT);
  });
});

describe("net", () => {
  it.each([-1, 1])("stops a low ball on side %s", (side) => {
    const b = ball({ x: side, y: 1.5, z: 0 }, { x: -side * 8, y: 0, z: 0 });
    let hit = null;
    for (let i = 0; i < 60 && hit === null; i++) {
      hit = stepBall(b, DT);
    }
    expect(hit).toBe("net");
    expect(Math.sign(b.pos.x)).toBe(side);
    expect(Math.sign(b.vel.x)).toBe(side);
    fly(b);
    expect(Math.sign(b.pos.x)).toBe(side);
  });

  it("lets a ball over the tape pass", () => {
    const b = ball({ x: -1, y: tape + 1, z: 0 }, { x: 8, y: 1, z: 0 });
    expect(fly(b).net).toBe(false);
    expect(b.pos.x).toBeGreaterThan(0);
  });

  it.each([0.05, 0.5, 2, 8])("never lets a ball rest on the tape (vx %s)", (vx) => {
    // At the top of its arc right as it reaches the net, just under clearing it.
    const b = ball({ x: -vx * DT * 0.5, y: tape - 0.001, z: 0 }, { x: vx, y: 0, z: 0 });
    expect(stepBall(b, DT)).toBe("net");
    fly(b, 5);
    expect(b.pos.y).toBeCloseTo(BALL.radius, 6);
  });
});

describe("clearingTime", () => {
  it.each([0.6, 2, 7])("passes over the net on the way to x = %s", (x) => {
    const from = { x: -0.5, y: 2.2, z: 0 };
    const to = { x, z: 1 };
    const time = clearingTime(from, to, 0.3, BALL.gravity);
    expect(time).toBeGreaterThanOrEqual(0.3);
    const b = ball({ ...from }, launch(from, to, time, BALL.gravity));
    expect(fly(b).net).toBe(false);
    expect(b.pos.x).toBeCloseTo(x, 6);
  });

  it("keeps the wanted time when that already clears", () => {
    const from = { x: -4, y: 2, z: 0 };
    expect(clearingTime(from, { x: 4, z: 0 }, 1.5, BALL.gravity)).toBe(1.5);
    expect(clearingTime(from, { x: -1, z: 0 }, 0.4, BALL.gravity)).toBe(0.4);
  });

  it("gives up rather than loop when the ball is all but in the net", () => {
    const time = clearingTime({ x: -1e-9, y: 0.5, z: 0 }, { x: 4, z: 0 }, 1, BALL.gravity);
    expect(Number.isFinite(time)).toBe(true);
  });
});
