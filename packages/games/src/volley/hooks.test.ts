import { describe, expect, it } from "vite-plus/test";
import { ATTACK } from "./attack.ts";
import { BALL, landing } from "./ball.ts";
import { HOOKS, flightFactor, worthOf } from "./hooks.ts";
import { MATCH, VolleyMatch } from "./match.ts";
import type { VolleyEvent } from "./match.ts";
import { PLAYER } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH } from "./touch.ts";

const PRESS = { button: "a", down: true };
const JUMP = { button: "b", down: true };
/** Seconds from take-off to the top of a jump. */
const RISE = PLAYER.jump / BALL.gravity;

const get = (m: VolleyMatch, id: string): Player => m.players.find((p) => p.id === id)!;

function put(m: VolleyMatch, id: string, x: number, z: number): Player {
  const p = get(m, id);
  Object.assign(p.pos, { x, z });
  return p;
}

function ballAt(m: VolleyMatch, x: number, y: number, z: number, vx = 0, vy = 0): void {
  Object.assign(m.ball.pos, { x, y, z });
  Object.assign(m.ball.vel, { x: vx, y: vy, z: 0 });
}

/** Where nobody can touch it for a good while. */
const park = (m: VolleyMatch) => ballAt(m, -7, 20, 0);

function steps(m: VolleyMatch, seconds: number): Array<VolleyEvent> {
  const events: Array<VolleyEvent> = [];
  for (let i = 0; i < Math.round(seconds / MATCH.step); i++) {
    m.update(MATCH.step);
    events.push(...m.takeEvents());
  }
  return events;
}

/** A rally with "a" and "c" on the left, "b" and "d" on the right, the ball out of the way. */
function rally(): VolleyMatch {
  const m = new VolleyMatch(["a", "b", "c", "d"], () => 0.5);
  m.input("a", PRESS);
  m.takeEvents();
  put(m, "a", -4, -2);
  put(m, "c", -4, 2);
  put(m, "b", 6, -3);
  put(m, "d", 6, 3);
  park(m);
  m.touches = { team: "left", count: 0, last: null };
  steps(m, TOUCH.still); // everyone has stood still long enough for a clean bump
  return m;
}

/** Drops the ball onto a player, lets them bump it, and takes it out of the way. */
function feed(m: VolleyMatch, id: string): void {
  const p = get(m, id);
  ballAt(m, p.pos.x, PLAYER.bumpHeight - 0.1, p.pos.z, 0, -1);
  expect(steps(m, MATCH.step).some((e) => e.type === "bump")).toBe(true);
  park(m);
}

/** "a" jumps at the net and attacks the ball `after` s into the jump. */
function attack(m: VolleyMatch, after = RISE, stick = { x: 0, y: 0 }): Array<VolleyEvent> {
  put(m, "a", -1.2, 0);
  m.input("a", JUMP);
  steps(m, after);
  m.input("a", { stick });
  const p = get(m, "a");
  ballAt(m, p.pos.x + 0.3, p.y + PLAYER.height + 0.2, p.pos.z, 0, -0.5);
  m.input("a", PRESS);
  return steps(m, MATCH.step);
}

const types = (events: Array<VolleyEvent>) => events.map((e) => e.type);

describe("what a point is worth", () => {
  it("is 2 for a hot ball or in the final rush, and never more", () => {
    expect(worthOf(HOOKS.hotAt, 100)).toBe(2);
    expect(worthOf(0, HOOKS.rush)).toBe(2);
    expect(worthOf(HOOKS.hotAt + 3, 10)).toBe(2);
    expect(worthOf(HOOKS.hotAt - 1, HOOKS.rush + 1)).toBe(1);
  });

  it("is scored as such", () => {
    const m = rally();
    m.crossings = HOOKS.hotAt;
    ballAt(m, 6.5, BALL.radius + 0.01, 0, 0, -1);
    put(m, "b", 2, -3);
    put(m, "d", 2, 3);
    expect(steps(m, MATCH.step)).toContainEqual(
      expect.objectContaining({ type: "point", team: "left", worth: 2 }),
    );
    expect(m.score.left).toBe(2);
  });
});

/** Seconds the bump of the `count + 1`th touch flies. */
const bumpTime = (crossings: number, count: number) => {
  const m = rally();
  m.crossings = crossings;
  m.touches = { team: "left", count, last: "c" };
  const p = get(m, "a");
  ballAt(m, p.pos.x, PLAYER.bumpHeight - 0.1, p.pos.z, 0, -1);
  steps(m, MATCH.step);
  return landing(m.ball).time;
};

describe("hot ball", () => {
  it("flies shorter with each crossing, up to a limit", () => {
    for (let n = 1; n <= HOOKS.maxSpeedUps; n++) {
      expect(flightFactor(n)).toBeLessThan(flightFactor(n - 1));
    }
    expect(flightFactor(0)).toBe(1);
    expect(flightFactor(HOOKS.maxSpeedUps + 5)).toBe(flightFactor(HOOKS.maxSpeedUps));
  });

  it("speeds up the bump over the net", () => {
    const third = MATCH.touches - 1;
    expect(bumpTime(HOOKS.maxSpeedUps, third)).toBeLessThan(bumpTime(0, third) - 0.1);
  });

  it("leaves a pass its height, to be attacked", () => {
    expect(bumpTime(HOOKS.maxSpeedUps, 0)).toBeCloseTo(bumpTime(0, 0));
  });

  it("counts crossings, and is called once a rally", () => {
    const m = rally();
    const events: Array<VolleyEvent> = [];
    for (let i = 0; i < HOOKS.hotAt + 2; i++) {
      const to = i % 2 === 0 ? 1 : -1;
      ballAt(m, -0.05 * to, 8, 0, 6 * to, 0);
      events.push(...steps(m, MATCH.step));
    }
    expect(m.crossings).toBe(HOOKS.hotAt + 2);
    expect(types(events).filter((t) => t === "hot")).toHaveLength(1);
  });
});

describe("final rush", () => {
  it("is called once a match", () => {
    const m = rally();
    expect(types(steps(m, 0.1))).not.toContain("rush");
    m.time = MATCH.length - HOOKS.rush;
    const events = steps(m, 1);
    expect(types(events).filter((t) => t === "rush")).toHaveLength(1);
  });
});

/** A rally in which the left side has made two clean bumps. */
function twoClean(): VolleyMatch {
  const m = rally();
  feed(m, "a");
  feed(m, "c");
  return m;
}

describe("super spike", () => {
  it("follows two clean bumps with a perfect spike", () => {
    const m = twoClean();
    const events = attack(m);
    expect(events).toContainEqual({ type: "super", id: "a" });
    expect(landing(m.ball).time + MATCH.step).toBeCloseTo(HOOKS.super, 1);
  });

  it("is a normal spike when pressed off the best moment", () => {
    const events = attack(twoClean(), RISE - ATTACK.perfect - 3 * MATCH.step);
    expect(types(events)).toContain("spike");
    expect(types(events)).not.toContain("super");
  });

  it.each(["a", "c"])("is a normal spike after an unclean bump by %s", (mover) => {
    const m = rally();
    for (const id of ["a", "c"]) {
      if (id === mover) {
        get(m, id).stillFor = -1;
      }
      feed(m, id);
    }
    const events = attack(m);
    expect(types(events)).toContain("spike");
    expect(types(events)).not.toContain("super");
  });

  it("is a normal spike on the second touch", () => {
    const m = rally();
    feed(m, "c");
    expect(types(attack(m))).not.toContain("super");
  });

  it("knocks its receiver down, the ball still popping up", () => {
    const m = twoClean();
    attack(m);
    const to = landing(m.ball);
    const b = put(m, "b", to.x, to.z);
    let bumped = false;
    for (let i = 0; i < 60 && !bumped; i++) {
      bumped = steps(m, MATCH.step).some((e) => e.type === "bump" && e.id === "b");
    }
    expect(bumped).toBe(true);
    expect(m.ball.vel.y).toBeGreaterThan(0);
    expect(b.mode).toBe("down");
    expect(Math.hypot(b.heading.x, b.heading.z)).toBeCloseTo(1);
    park(m);
    steps(m, HOOKS.knockDown - 2 * MATCH.step);
    expect(b.mode).toBe("down");
    steps(m, 3 * MATCH.step);
    expect(b.mode).toBe("stand");
  });

  it("scores as a super", () => {
    const m = twoClean();
    attack(m);
    expect(steps(m, 1)).toContainEqual(expect.objectContaining({ type: "point", how: "super" }));
  });
});
