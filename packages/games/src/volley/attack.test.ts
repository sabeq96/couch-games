import { describe, expect, it } from "vite-plus/test";
import { ATTACK, DIVE, aimOf, spikePower } from "./attack.ts";
import { BALL, landing } from "./ball.ts";
import { COURT, isIn, sideOf } from "./court.ts";
import { MATCH, VolleyMatch } from "./match.ts";
import type { VolleyEvent } from "./match.ts";
import { NET_GAP, PLAYER, jump, newPlayer, stepPlayer } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH } from "./touch.ts";

const PRESS = { button: "a", down: true };
const JUMP = { button: "b", down: true };
/** Seconds from take-off to the top of a jump. */
const RISE = PLAYER.jump / BALL.gravity;

const get = (m: VolleyMatch, id: string): Player => m.players.find((p) => p.id === id)!;

/** A rally with "a" and "c" on the left, "b" and "d" on the right, the ball high and out of the way. */
function rally(): VolleyMatch {
  const m = new VolleyMatch(["a", "b", "c", "d"], () => 0.5);
  m.input("a", PRESS);
  m.takeEvents();
  put(m, "a", -4, -2);
  put(m, "c", -4, 2);
  put(m, "b", 4, -2);
  put(m, "d", 4, 2);
  park(m);
  m.touches = { team: "left", count: 0, last: null }; // anyone may play it, the server too
  return m;
}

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

/** Puts the ball at the raised hand of a player. */
function toHand(m: VolleyMatch, id: string, dx = 0.3): void {
  const p = get(m, id);
  ballAt(m, p.pos.x + dx, p.y + PLAYER.height + 0.2, p.pos.z, 0, -0.5);
}

const find = <T extends VolleyEvent["type"]>(events: Array<VolleyEvent>, type: T) =>
  events.find((e): e is Extract<VolleyEvent, { type: T }> => e.type === type);

/** "a" jumps at the net and attacks the ball `after` s into the jump. */
function attack(after: number, stick = { x: 0, y: 0 }) {
  const m = rally();
  put(m, "a", -1.2, 0);
  m.input("a", JUMP);
  steps(m, after);
  m.input("a", { stick });
  toHand(m, "a");
  m.input("a", PRESS);
  const events = steps(m, MATCH.step);
  return { m, events, spike: find(events, "spike") };
}

describe("aim", () => {
  it.each(["left", "right"] as const)(
    "goes deeper with the stick toward the opponents (%s)",
    (t) => {
      const over = t === "left" ? 1 : -1;
      const depth = (x: number) => aimOf(t, { x: x * over, z: 0 }).x * over;
      expect(depth(1)).toBeGreaterThan(6);
      expect(depth(0)).toBeCloseTo(4);
      expect(depth(-1)).toBeLessThan(2);
      expect(depth(-1)).toBeGreaterThan(0);
    },
  );

  it.each(["left", "right"] as const)("stays in the other half, inside the lines (%s)", (team) => {
    const over = team === "left" ? 1 : -1;
    for (const x of [-1, 0, 1]) {
      for (const z of [-1, 0, 1]) {
        const to = aimOf(team, { x, z });
        expect(to.x * over).toBeGreaterThan(0);
        expect(Math.abs(to.x)).toBeLessThan(COURT.halfLength);
        expect(isIn(to.x, to.z)).toBe(true);
      }
    }
  });

  it("goes to the side the stick points", () => {
    expect(aimOf("left", { x: 0, z: 1 }).z).toBeGreaterThan(2);
    expect(aimOf("left", { x: 0, z: -1 }).z).toBeLessThan(-2);
  });
});

describe("spike power", () => {
  it("is nothing at take-off and full at the top", () => {
    const p = newPlayer("a", "left");
    jump(p);
    expect(spikePower(p)).toBeCloseTo(0);
    stepPlayer(p, RISE);
    expect(spikePower(p)).toBeCloseTo(1);
  });
});

describe("spike", () => {
  it("is faster at the top of the jump than on the way down, and clears the net", () => {
    const late = attack(RISE + 0.35);
    const top = attack(RISE);
    expect(late.spike).toMatchObject({ id: "a" });
    expect(top.spike!.power).toBeGreaterThan(0.9);
    expect(late.spike!.power).toBeLessThan(0.5);
    expect(landing(top.m.ball).time).toBeLessThan(landing(late.m.ball).time);
    for (const { m } of [late, top]) {
      const events = steps(m, 0.3);
      expect(find(events, "net")).toBeUndefined();
      expect(sideOf(m.ball.pos.x)).toBe("right");
    }
  });

  it.each([-7, -4, -1])("never goes into the net from %s m", (x) => {
    for (const stick of [-1, 0, 1]) {
      const m = rally();
      put(m, "a", x, 0);
      m.input("a", JUMP);
      steps(m, RISE);
      m.input("a", { stick: { x: stick, y: 0 } });
      toHand(m, "a", 0);
      m.input("a", PRESS);
      expect(find(steps(m, 3), "net")).toBeUndefined();
    }
  });

  it("still hits late in a jump when pressed at its start", () => {
    const m = rally();
    put(m, "a", -1.2, 0);
    m.input("a", JUMP);
    m.input("a", PRESS);
    steps(m, 1.7 * RISE);
    toHand(m, "a");
    expect(find(steps(m, MATCH.step), "spike")).toBeDefined();
  });

  it("is held back to the best of the jump while the ball stays in reach", () => {
    const m = rally();
    const a = put(m, "a", -1.2, 0);
    m.input("a", JUMP);
    steps(m, 0.2);
    ballAt(m, -1.2, 3.5, 0);
    m.input("a", PRESS);
    expect(find(steps(m, MATCH.step), "spike")).toBeUndefined();
    while (!find(steps(m, MATCH.step), "spike")) {
      expect(atTop(a)).toBe(false);
    }
    expect(atTop(a)).toBe(true);
  });

  it("does not carry whoever has swung along the stick: it only aims", () => {
    const m = rally();
    const c = put(m, "c", -4, 2);
    m.input("c", { stick: { x: 1, y: 0 } });
    m.input("c", JUMP);
    steps(m, MATCH.step);
    m.input("c", PRESS);
    steps(m, MATCH.step);
    const from = c.pos.x;
    steps(m, 0.3);
    expect(c.pos.x).toBeCloseTo(from);
  });

  it("is made by the nearer of two team mates only", () => {
    const m = rally();
    put(m, "a", -2, 0.8);
    put(m, "c", -2, 0.2);
    m.input("a", JUMP);
    m.input("c", JUMP);
    steps(m, RISE);
    ballAt(m, -2, get(m, "a").y + PLAYER.height, 0);
    m.input("a", PRESS);
    m.input("c", PRESS);
    const events = steps(m, 0.1);
    expect(events.filter((e) => e.type === "spike")).toMatchObject([{ id: "c" }]);
  });

  it("counts as a touch, a fourth one losing the point", () => {
    const m = rally();
    put(m, "a", -1.2, 0);
    m.touches = { team: "left", count: MATCH.touches, last: "c" };
    m.input("a", JUMP);
    steps(m, RISE);
    toHand(m, "a");
    m.input("a", PRESS);
    const events = steps(m, MATCH.step);
    expect(find(events, "spike")).toBeUndefined();
    expect(find(events, "point")).toMatchObject({ team: "right" });
  });

  it("scores as a spike", () => {
    const { m } = attack(RISE);
    put(m, "b", 6, -3);
    put(m, "d", 6, 3);
    expect(find(steps(m, 2), "point")).toMatchObject({ team: "left", how: "spike" });
  });
});

/**
 * "a" passes `far` m to "c", who waits on the landing spot and jumps `wait` steps later, pressing A
 * whenever `pressing` says; whether "c" gets a spike.
 */
function hitsPass(far: number, wait: number, pressing: (c: Player) => boolean): boolean {
  const m = rally();
  put(m, "a", -4, -far / 2);
  const c = put(m, "c", -TOUCH.netSpot, far / 2);
  ballAt(m, -4, PLAYER.bumpHeight - 0.1, -far / 2, 0, -1);
  expect(find(steps(m, MATCH.step), "bump")).toMatchObject({ id: "a" });
  steps(m, wait * MATCH.step);
  m.input("c", JUMP);
  while (c.mode === "air") {
    if (pressing(c)) {
      m.input("c", PRESS);
    }
    if (find(steps(m, MATCH.step), "spike")) {
      return true;
    }
  }
  return false;
}

const atTop = (c: Player) => Math.abs(c.vy) / BALL.gravity <= ATTACK.perfect;

describe.each([2, 4, 6])("a pass of %s m", (far) => {
  const waits = Array.from({ length: 2 / MATCH.step }, (_, i) => i);

  it("can be hit at every jump time across one window", () => {
    const hits = waits.filter((wait) => hitsPass(far, wait, () => true));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.at(-1)! - hits[0] + 1).toBe(hits.length);
  });

  it("can be hit at the best moment of a jump", () => {
    expect(waits.some((wait) => hitsPass(far, wait, atTop))).toBe(true);
  });
});

describe("after the third touch", () => {
  it("leaves a spike on its way over to a team mate's press", () => {
    const m = rally();
    put(m, "a", -1.2, 0);
    put(m, "c", -1.2, 0.4);
    m.touches = { team: "left", count: 2, last: "c" };
    m.input("a", JUMP);
    m.input("c", JUMP);
    steps(m, RISE);
    toHand(m, "a");
    m.input("a", PRESS);
    expect(find(steps(m, MATCH.step), "spike")).toMatchObject({ id: "a" });
    m.input("c", PRESS);
    const events = steps(m, 0.2); // a perfect one is soon down
    expect(find(events, "spike")).toBeUndefined();
    expect(find(events, "point")).toBeUndefined();
    expect(sideOf(m.ball.pos.x)).toBe("right");
  });

  it("leaves a bump on its way over to a team mate under it", () => {
    const m = rally();
    put(m, "c", -0.6, 0);
    m.touches = { team: "left", count: MATCH.touches, last: "a" };
    ballAt(m, -0.5, PLAYER.bumpHeight - 0.1, 0, 4, -0.1);
    const events = steps(m, MATCH.step);
    expect(find(events, "bump")).toBeUndefined();
    expect(find(events, "point")).toBeUndefined();
  });

  it("still faults a team mate who plays it coming back off the net", () => {
    const m = rally();
    put(m, "c", -0.6, 0);
    m.touches = { team: "left", count: MATCH.touches, last: "a" };
    ballAt(m, -0.5, PLAYER.bumpHeight - 0.1, 0, -1, -1);
    expect(find(steps(m, MATCH.step), "point")).toMatchObject({ team: "right", how: "error" });
  });
});

describe("a point after an earlier attack", () => {
  it.each(["bump", "dive"])("is not called by it once a %s has gone over", (by) => {
    const { m } = attack(RISE);
    park(m);
    steps(m, 1);
    m.touches = { team: "left", count: 2, last: "c" };
    const a = put(m, "a", -4, 0);
    put(m, "b", 7, -5);
    put(m, "d", 7, 5);
    ballAt(m, a.pos.x, 1, a.pos.z - 0.5, 0, -1);
    if (by === "dive") {
      m.input("a", PRESS);
    }
    const events = steps(m, 4);
    expect(find(events, "bump")).toMatchObject({ id: "a" });
    expect(find(events, "point")).toMatchObject({ team: "left", how: "error" });
  });
});

describe("attack at the net", () => {
  it.each([-0.1, -0.5])("still flies hard from a low ball %s m off it", (x) => {
    for (const stick of [-1, 0, 1]) {
      const m = rally();
      put(m, "a", -0.6, 0);
      m.input("a", JUMP);
      steps(m, RISE);
      m.input("a", { stick: { x: stick, y: 0 } });
      ballAt(m, x, 2, 0);
      m.input("a", PRESS);
      expect(find(steps(m, MATCH.step), "spike")).toBeDefined();
      expect(landing(m.ball).time).toBeLessThan(1.3);
      expect(find(steps(m, 0.5), "net")).toBeUndefined();
    }
  });
});

/** "b" jumps at the net as the left team's ball comes over. */
function over(at = { x: NET_GAP, z: 0 }, airborne = true) {
  const m = rally();
  put(m, "b", at.x, at.z);
  put(m, "d", 6, 3);
  m.touches = { team: "left", count: 3, last: "a" };
  if (airborne) {
    m.input("b", JUMP);
  }
  steps(m, 0.3);
  ballAt(m, -0.2, 2.8, 0, 8, 0);
  return { m, events: steps(m, 0.1) };
}

describe("block", () => {
  it("sends the ball back and clears both sides' touches", () => {
    const { m, events } = over();
    expect(find(events, "block")).toEqual({ type: "block", id: "b" });
    expect(m.ball.vel.x).toBeLessThan(0);
    expect(sideOf(landing(m.ball).x)).toBe("left");
    expect(m.touches).toMatchObject({ count: 0, last: null });
    put(m, "a", -7, -3);
    put(m, "c", -7, 3);
    expect(find(steps(m, 2), "point")).toMatchObject({ team: "right", how: "block" });
  });

  it.each([-1, 1])("keeps a wide ball inside the lines (%s)", (side) => {
    const z = side * (COURT.halfWidth + 0.5);
    const m = rally();
    put(m, "b", NET_GAP, z);
    m.touches = { team: "left", count: 3, last: "a" };
    m.input("b", JUMP);
    steps(m, 0.3);
    Object.assign(m.ball.pos, { x: -0.2, y: 2.8, z });
    Object.assign(m.ball.vel, { x: 8, y: 0, z: 0 });
    expect(find(steps(m, 0.1), "block")).toBeDefined();
    const to = landing(m.ball);
    expect(isIn(to.x, to.z)).toBe(true);
  });

  it.each([
    ["from the ground", { x: NET_GAP, z: 0 }, false],
    ["from far off the net", { x: 3, z: 0 }, true],
    ["from the side of the ball", { x: NET_GAP, z: 3 }, true],
  ])("does not happen %s", (_, at, airborne) => {
    expect(find(over(at, airborne).events, "block")).toBeUndefined();
  });
});

describe("dive", () => {
  it("goes along a stick that points away from the ball", () => {
    const m = rally();
    m.input("c", { stick: { x: 0, y: 0.5 } });
    m.input("c", PRESS);
    expect(find(steps(m, MATCH.step), "dive")).toEqual({ type: "dive", id: "c" });
    expect(get(m, "c").mode).toBe("dive");
    steps(m, DIVE.time);
    expect(get(m, "c").pos.z).toBeCloseTo(2 + DIVE.speed * DIVE.time, 0);
    expect(get(m, "c").pos.x).toBeCloseTo(-4);
  });

  it("goes for the ball with a stick that points roughly there", () => {
    const m = rally();
    ballAt(m, -4, 20, -2);
    m.input("c", { stick: { x: 0.4, y: -0.8 } });
    m.input("c", PRESS);
    steps(m, DIVE.time);
    expect(get(m, "c").pos.x).toBeCloseTo(-4, 1);
  });

  it("goes toward the ball with the stick at rest", () => {
    const m = rally();
    ballAt(m, -4, 20, -2);
    m.input("c", PRESS);
    steps(m, DIVE.time);
    expect(get(m, "c").pos.z).toBeLessThan(0);
    expect(get(m, "c").pos.x).toBeCloseTo(-4);
  });

  it("lobs a ball it reaches high, and gets up soon", () => {
    const m = rally();
    ballAt(m, -4, 1, -0.5, 0, -1);
    m.input("c", PRESS);
    const events = steps(m, 0.2);
    expect(find(events, "bump")).toMatchObject({ id: "c" });
    expect(m.ball.vel.y).toBeGreaterThan(5);
    steps(m, DIVE.time - 0.2 + DIVE.saved + 2 * MATCH.step);
    expect(get(m, "c").mode).toBe("stand");
  });

  it("leaves a ball a team mate has just saved", () => {
    const m = rally();
    put(m, "a", -4, -2.8);
    put(m, "c", -4, 2.9);
    m.touches = { team: "left", count: 2, last: null };
    ballAt(m, -4, 1, 0, 0, -1);
    m.input("a", PRESS);
    m.input("c", PRESS);
    const events = steps(m, DIVE.time);
    expect(events.filter((e) => e.type === "dive")).toHaveLength(2);
    expect(events.filter((e) => e.type === "bump")).toHaveLength(1);
    expect(find(events, "point")).toBeUndefined();
  });

  it("leaves a player who misses on the sand", () => {
    const m = rally();
    park(m);
    const c = get(m, "c");
    m.input("c", PRESS);
    steps(m, DIVE.time + DIVE.saved + 2 * MATCH.step);
    expect(c.mode).toBe("down");
    const at = { ...c.pos };
    m.input("c", { stick: { x: 1, y: 0 } });
    m.input("c", JUMP);
    steps(m, 0.1);
    expect(c.pos).toEqual(at);
    expect(c.mode).toBe("down");
    steps(m, DIVE.missed - DIVE.saved);
    expect(c.mode).toBe("stand");
  });

  it.each([[[PRESS, JUMP]], [[JUMP, PRESS]]])(
    "is not made when B and A arrive before the same step (%o)",
    (presses) => {
      const m = rally();
      for (const press of presses) {
        m.input("c", press);
      }
      const events = steps(m, MATCH.step);
      expect(find(events, "dive")).toBeUndefined();
      expect(get(m, "c").mode).toBe("air");
      expect(get(m, "c").armed).toBe(true);
    },
  );

  it("is not made by whoever played the ball last, such as a server tapping A again", () => {
    const m = new VolleyMatch(["a", "b"], () => 0.5);
    m.input("a", PRESS);
    steps(m, 1);
    m.input("a", PRESS);
    expect(find(steps(m, MATCH.step), "dive")).toBeUndefined();
    m.touches.last = "b";
    m.input("a", PRESS);
    expect(find(steps(m, MATCH.step), "dive")).toBeDefined();
  });

  it("is not made by a press on the last step of a jump", () => {
    const m = rally();
    const c = get(m, "c");
    m.input("c", JUMP);
    while (c.y + c.vy * MATCH.step - (BALL.gravity * MATCH.step ** 2) / 2 > 0) {
      steps(m, MATCH.step);
    }
    m.input("c", PRESS);
    expect(find(steps(m, MATCH.step), "dive")).toBeUndefined();
    expect(c.mode).toBe("stand");
  });

  it("is not made outside a rally", () => {
    const m = new VolleyMatch(["a", "b"], () => 0.5);
    m.input("b", PRESS);
    expect(find(steps(m, MATCH.step), "dive")).toBeUndefined();
  });

  it("leaves whoever saved unable to jump until the ball has crossed the net", () => {
    const m = rally();
    const c = put(m, "c", -4, 0);
    m.input("c", { stick: { x: -1, y: 0 } });
    ballAt(m, -6.3, 1, 0, 0, -1);
    m.input("c", PRESS);
    expect(find(steps(m, DIVE.time), "bump")).toMatchObject({ id: "c", save: true });
    expect(c.dizzy).toBe(true);
    park(m);
    steps(m, DIVE.time + DIVE.saved);
    expect(c.mode).toBe("stand");
    m.input("c", JUMP);
    expect(c.mode).toBe("stand");
    ballAt(m, -0.1, 5, 0, 6, 0);
    steps(m, MATCH.step);
    m.input("c", JUMP);
    expect(c.mode).toBe("air");
  });

  it("keeps the diver within the court and on their side", () => {
    const m = rally();
    put(m, "c", -1, 0);
    m.input("c", { stick: { x: 1, y: 0 } });
    m.input("c", PRESS);
    steps(m, DIVE.time);
    expect(get(m, "c").pos.x).toBe(-NET_GAP);
    expect(Math.abs(get(m, "c").pos.z)).toBeLessThanOrEqual(COURT.halfWidth + COURT.chase);
  });
});

/** "c" presses A alone, under a high pass of "a", `after` s into its flight. */
function pressed(after: number) {
  const m = rally();
  put(m, "a", -4, -2);
  const c = put(m, "c", -3, 2);
  ballAt(m, -4, PLAYER.bumpHeight - 0.1, -2, 0, -1);
  expect(find(steps(m, MATCH.step), "bump")).toMatchObject({ id: "a" });
  Object.assign(c.pos, { x: landing(m.ball).x });
  steps(m, after);
  m.input("c", PRESS);
  return steps(m, 2.5);
}

describe("A on the sand under one's ball", () => {
  it.each([0.1, 0.5, 0.9, 1.2])("jumps and spikes when pressed %s s into a pass", (after) => {
    const events = pressed(after);
    expect(find(events, "dive")).toBeUndefined();
    expect(find(events, "spike")).toMatchObject({ id: "c" });
  });

  it("is a stronger spike when well timed than when pressed much too soon", () => {
    const powered = [0.1, 0.8, 0.9, 1].map((t) => find(pressed(t), "spike")!.powered);
    expect(powered[0]).toBe(false);
    expect(powered).toContain(true);
  });

  it("leaves a ball too low to jump for to a bump, not a dive", () => {
    const m = rally();
    put(m, "c", -4, 1);
    ballAt(m, -4, 2, 1, 0, -4);
    m.input("c", PRESS);
    const events = steps(m, 0.2);
    expect(find(events, "dive")).toBeUndefined();
    expect(find(events, "bump")).toMatchObject({ id: "c", save: false });
  });
});
