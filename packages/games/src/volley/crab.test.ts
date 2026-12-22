import { describe, expect, it } from "vite-plus/test";
import { COURT } from "./court.ts";
import { CRAB, Crab } from "./crab.ts";
import { MATCH, VolleyMatch } from "./match.ts";
import type { VolleyEvent } from "./match.ts";
import { newPlayer } from "./player.ts";
import type { Player } from "./player.ts";

/** A player standing where the crab is. */
function under(crab: Crab): Player {
  const p = newPlayer("a", "left");
  Object.assign(p.pos, crab.pos);
  return p;
}

/** Steps the crab for `seconds`, keeping `p` under it and on their feet; the trips on the way. */
function follow(crab: Crab, p: Player, seconds: number): number {
  let trips = 0;
  for (let i = 0; i < Math.round(seconds / MATCH.step); i++) {
    p.mode = p.mode === "air" ? "air" : "stand";
    Object.assign(p.pos, crab.pos);
    trips += crab.step(MATCH.step, [p]).length;
  }
  return trips;
}

describe("crab", () => {
  it("walks one half, then the other, and back", () => {
    const crab = new Crab();
    const seen: Array<number> = [];
    for (let i = 0; i < 60 / MATCH.step; i++) {
      crab.step(MATCH.step, []);
      const { x, z } = crab.pos;
      expect(Math.abs(x)).toBeLessThanOrEqual(CRAB.x + 1e-9);
      expect(Math.abs(z)).toBeLessThanOrEqual(COURT.halfWidth + 1e-9);
      const half = Math.abs(Math.abs(x) - CRAB.x) < 1e-9 ? Math.sign(x) : 0;
      if (half !== 0 && seen.at(-1) !== half) {
        seen.push(half);
      }
    }
    expect(seen.slice(0, 3)).toEqual([-1, 1, -1]);
  });

  it("walks at its speed", () => {
    const crab = new Crab();
    const from = { ...crab.pos };
    crab.step(1, []);
    expect(Math.hypot(crab.pos.x - from.x, crab.pos.z - from.z)).toBeCloseTo(CRAB.speed);
  });

  it("trips a player once, then not until their immunity is over", () => {
    const crab = new Crab();
    const p = under(crab);
    expect(crab.step(MATCH.step, [p])).toEqual(["a"]);
    expect(p).toMatchObject({ mode: "down", downFor: CRAB.trip });
    expect(follow(crab, p, CRAB.immune - 0.1)).toBe(0);
    expect(follow(crab, p, 0.2)).toBe(1);
  });

  it("leaves alone a player in the air or out of its reach", () => {
    const crab = new Crab();
    const jumper = under(crab);
    jumper.mode = "air";
    expect(follow(crab, jumper, 1)).toBe(0);
    const away = newPlayer("b", "right");
    expect(crab.step(MATCH.step, [away])).toEqual([]);
    Object.assign(away.pos, { x: crab.pos.x + CRAB.radius + 0.1, z: crab.pos.z });
    expect(crab.step(MATCH.step, [away])).toEqual([]);
  });

  it("trips in a rally only, after the serve has had its time, saying who", () => {
    const m = new VolleyMatch(["a", "b", "c"], () => 0.5);
    const c = m.players[2]; // on the left, where the crab starts
    const trips = (seconds: number) => {
      const events: Array<VolleyEvent> = [];
      for (let i = 0; i < seconds / MATCH.step; i++) {
        Object.assign(c.pos, m.crab.pos);
        m.update(MATCH.step);
        events.push(...m.takeEvents());
      }
      return events.filter((e) => e.type === "trip");
    };
    expect(trips(1)).toEqual([]);
    m.input("a", { button: "a", down: true });
    Object.assign(m.ball.pos, { x: -7, y: 40, z: 0 }); // kept up
    expect(trips(CRAB.grace - 0.1)).toEqual([]);
    expect(trips(0.2)).toEqual([{ type: "trip", id: "c" }]);
    expect(c.mode).toBe("down");
  });

  it("leaves a receiver on their feet while the serve flies to them", () => {
    const m = new VolleyMatch(["a", "b", "c", "d"], () => 0.5);
    const receiver = m.players[1];
    m.input("a", { button: "a", down: true });
    m.takeEvents();
    let flown = 0;
    for (; flown < CRAB.grace - 0.1 && m.touches.team === "left"; flown += MATCH.step) {
      Object.assign(m.crab.pos, receiver.pos);
      m.update(MATCH.step);
      expect(m.takeEvents().map((e) => e.type)).not.toContain("trip");
      expect(receiver.mode).toBe("stand");
    }
    expect(flown).toBeGreaterThan(1.5); // the whole flight of the serve
  });
});
