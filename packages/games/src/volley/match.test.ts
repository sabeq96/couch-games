import { describe, expect, it } from "vite-plus/test";
import { BALL, landing } from "./ball.ts";
import { COURT, serveSpot, sideOf } from "./court.ts";
import type { Team } from "./court.ts";
import { MATCH, VolleyMatch } from "./match.ts";
import type { VolleyEvent } from "./match.ts";
import { PLAYER } from "./player.ts";
import type { Player } from "./player.ts";
import { TOUCH } from "./touch.ts";

const IDS = ["a", "b", "c", "d"];
const PRESS = { button: "a", down: true };

const make = (): VolleyMatch => new VolleyMatch(IDS, () => 0.5);
const get = (m: VolleyMatch, id: string): Player => m.players.find((p) => p.id === id)!;

/** Steps until `done`, returning the events on the way. */
function run(m: VolleyMatch, done: (events: Array<VolleyEvent>) => boolean, seconds = 10) {
  const events: Array<VolleyEvent> = [];
  for (let i = 0; i < seconds / MATCH.step; i++) {
    m.update(MATCH.step);
    events.push(...m.takeEvents());
    if (done(events)) {
      return events;
    }
  }
  throw new Error("never happened");
}

const until = (m: VolleyMatch, type: VolleyEvent["type"], seconds?: number) =>
  run(m, (events) => events.some((e) => e.type === type), seconds);

function serve(m: VolleyMatch): void {
  run(m, () => m.phase === "serve");
  m.input(m.server, PRESS);
  m.takeEvents();
}

/** Puts the ball just above the sand at a spot, falling. */
function drop(m: VolleyMatch, x: number, z: number, y = BALL.radius + 0.01): void {
  Object.assign(m.ball.pos, { x, y, z });
  Object.assign(m.ball.vel, { x: 0, y: -1, z: 0 });
}

/** Ends the rally with a ball on an empty spot of `loser`'s half; returns the events. */
function lose(m: VolleyMatch, loser: Team): Array<VolleyEvent> {
  serve(m);
  drop(m, loser === "left" ? -6.5 : 6.5, 0);
  return until(m, "point");
}

/** Drops the ball onto a player and waits for the bump. */
function feed(m: VolleyMatch, id: string): VolleyEvent {
  const p = get(m, id);
  drop(m, p.pos.x, p.pos.z, PLAYER.bumpHeight - 0.1);
  return until(m, "bump").find((e) => e.type === "bump")!;
}

describe("teams", () => {
  it("alternate in join order", () => {
    expect(make().players.map((p) => p.team)).toEqual(["left", "right", "left", "right"]);
  });

  it("start apart, on their own side", () => {
    const m = make();
    serve(m);
    for (const p of m.players) {
      expect(sideOf(p.pos.x)).toBe(p.team);
    }
    expect(get(m, "b").pos).not.toEqual(get(m, "d").pos);
  });
});

describe("a match nobody plays", () => {
  it("serves itself after each point and ends", () => {
    const m = make();
    const serves: Array<number> = [];
    const points: Array<number> = [];
    let steps = 0;
    let ended = false;
    for (; !ended && steps < (20 * 60) / MATCH.step; steps++) {
      m.update(MATCH.step);
      for (const e of m.takeEvents()) {
        if (e.type === "serve") {
          serves.push(steps * MATCH.step);
        }
        if (e.type === "point") {
          points.push(steps * MATCH.step);
        }
        ended ||= e.type === "end";
      }
    }
    expect(ended).toBe(true);
    expect(m.phase).toBe("over");
    expect(serves[0]).toBeCloseTo(MATCH.serveWait, 1);
    serves.slice(1).forEach((t, i) => {
      expect(t - points[i]).toBeCloseTo(MATCH.pointPause + MATCH.serveWait, 1);
    });
  });
});

describe("serve", () => {
  it("goes from the server's spot when they press A", () => {
    const m = make();
    const spot = serveSpot("left");
    expect(m.server).toBe("a");
    expect(get(m, "a").pos).toEqual(spot);
    m.input("c", PRESS);
    expect(m.phase).toBe("serve");
    m.input("a", PRESS);
    expect(m.phase).toBe("rally");
    expect(m.takeEvents()).toEqual([{ type: "serve", id: "a" }]);
    expect(m.ball.pos).toMatchObject({ x: spot.x, z: spot.z });
  });

  it("keeps the server on the spot while they aim", () => {
    const m = make();
    m.input("a", { stick: { x: 1, y: 1 } });
    m.update(1);
    expect(get(m, "a").pos).toEqual(serveSpot("left"));
  });

  it.each(["a", "b"])("lands deeper with the stick toward the opponents (%s)", (id) => {
    const depth = (x: number): number => {
      const m = make();
      if (id === "b") {
        lose(m, "right");
      }
      run(m, () => m.phase === "serve");
      expect(m.server).toBe(id);
      m.input(id, { stick: { x, y: 0 } });
      m.input(id, PRESS);
      return Math.abs(landing(m.ball).x);
    };
    expect(depth(id === "a" ? 1 : -1)).toBeGreaterThan(depth(0));
  });
});

describe("input", () => {
  it("clamps the stick to length 1", () => {
    const m = make();
    m.input("a", { stick: { x: 3, y: 4 } });
    expect(get(m, "a").stick).toEqual({ x: 0.6, z: 0.8 });
  });

  it("jumps on B and ignores what it does not know", () => {
    const m = make();
    serve(m);
    m.input("c", { button: "b", down: true });
    expect(get(m, "c").mode).toBe("air");
    for (const data of [null, 1, { stick: null }, { stick: { x: Number.NaN, y: 0 } }, { aim: 1 }]) {
      m.input("a", data);
    }
    m.input("nobody", PRESS);
    expect(get(m, "a").stick).toEqual({ x: 0, z: 0 });
  });
});

describe("bumps", () => {
  it("pass twice to the team mate, then go over", () => {
    const m = make();
    serve(m);
    for (const [id, mate] of [
      ["b", "d"],
      ["d", "b"],
    ]) {
      expect(feed(m, id)).toMatchObject({ id, clean: true });
      const to = landing(m.ball);
      // Perfect: level with the team mate, by the net.
      const near = { x: TOUCH.netSpot, z: get(m, mate).pos.z };
      expect(Math.hypot(to.x - near.x, to.z - near.z)).toBeLessThan(0.5);
      expect(sideOf(to.x)).toBe("right");
    }
    expect(m.touches).toMatchObject({ team: "right", count: 2 });
    feed(m, "b");
    expect(sideOf(landing(m.ball).x)).toBe("left");
    run(m, () => m.touches.count === 0);
    expect(sideOf(m.ball.pos.x)).toBe("left");
  });

  it("are clean from a player on the move too, but not from one off the ball", () => {
    const m = make();
    serve(m);
    m.input("b", { stick: { x: 1, y: 0 } });
    expect(feed(m, "b")).toMatchObject({ clean: true });
    const { x, z } = get(m, "d").pos;
    drop(m, x, z + TOUCH.sweet + 0.3, PLAYER.bumpHeight - 0.1);
    expect(until(m, "bump")).toContainEqual({ type: "bump", id: "d", clean: false, save: false });
  });

  it("do not let one player touch twice", () => {
    const m = make();
    serve(m);
    feed(m, "b");
    drop(m, get(m, "b").pos.x, get(m, "b").pos.z, PLAYER.bumpHeight - 0.1);
    const events = until(m, "point");
    expect(events.some((e) => e.type === "bump")).toBe(false);
  });

  it("go to the lower id of two team mates equally near", () => {
    const m = new VolleyMatch(["d", "a", "b", "c"], () => 0.5);
    serve(m);
    Object.assign(get(m, "d").pos, { x: -4, z: 0.5 });
    Object.assign(get(m, "b").pos, { x: -4, z: -0.5 });
    drop(m, -4, 0, PLAYER.bumpHeight - 0.1);
    expect(until(m, "bump").find((e) => e.type === "bump")).toMatchObject({ id: "b" });
  });

  it("make a fourth touch a point for the others", () => {
    const m = make();
    serve(m);
    feed(m, "b");
    feed(m, "d");
    feed(m, "b");
    drop(m, get(m, "d").pos.x, get(m, "d").pos.z, PLAYER.bumpHeight - 0.1);
    const events = until(m, "point");
    expect(events.at(-1)).toEqual({ type: "point", team: "left", how: "error", worth: 1 });
    expect(events.some((e) => e.type === "bump")).toBe(false);
  });
});

describe("points", () => {
  it("go to the right team for sand in the left half", () => {
    const m = make();
    const events = lose(m, "left");
    expect(events).toContainEqual({ type: "sand", x: -6.5, z: 0, in: true });
    expect(m.score).toEqual({ left: 0, right: 1 });
  });

  it("call an unreturned serve a serve", () => {
    const m = make();
    m.input("a", { stick: { x: 1, y: 0 } }); // deep, behind them both
    serve(m);
    expect(until(m, "point")).toContainEqual({
      type: "point",
      team: "left",
      how: "serve",
      worth: 1,
    });
  });

  it("go to the receivers when the serve is out", () => {
    const m = make();
    serve(m);
    drop(m, COURT.halfLength + 1, 0);
    const events = until(m, "point");
    expect(events).toContainEqual({ type: "point", team: "right", how: "error", worth: 1 });
  });

  it("give the serve to the losers wherever the ball came down", () => {
    const m = make();
    serve(m);
    drop(m, COURT.halfLength + 1, 0); // out, beyond the receivers
    until(m, "point");
    run(m, () => m.phase === "serve");
    expect(m.server).toBe("c");
  });

  it("go against whoever touched last when the ball is out", () => {
    const m = make();
    serve(m);
    drop(m, 6, 0);
    feed(m, "b");
    drop(m, -COURT.halfLength - 1, 0);
    until(m, "point");
    expect(m.score).toEqual({ left: 1, right: 0 });
  });

  it("give the serve to the losers, their two players taking turns", () => {
    const m = make();
    const servers: Array<string> = [];
    for (const loser of ["right", "right", "left", "right"] as const) {
      lose(m, loser);
      run(m, () => m.phase === "serve");
      servers.push(m.server);
    }
    expect(servers).toEqual(["b", "d", "c", "b"]);
  });
});

describe("the end", () => {
  it("is for the first side to the points", () => {
    const m = make();
    lose(m, "right");
    m.score.left = MATCH.points - 1;
    serve(m);
    drop(m, 6.5, 0);
    const events = until(m, "point");
    expect(events.at(-1)).toEqual({ type: "win", team: "left" });
    expect(until(m, "end")).toEqual([{ type: "end" }]);
    expect(m.phase).toBe("over");
  });

  it("plays on short of them", () => {
    const m = make();
    m.score.left = MATCH.points - 2;
    const events = lose(m, "right");
    expect(events.map((e) => e.type)).not.toContain("win");
    run(m, () => m.phase === "serve");
  });

  it("gives every player their team's points, winners first", () => {
    const m = make();
    lose(m, "left");
    expect(m.result()).toEqual({
      scores: [
        { playerId: "b", score: 1 },
        { playerId: "d", score: 1 },
        { playerId: "a", score: 0 },
        { playerId: "c", score: 0 },
      ],
    });
  });
});

describe("drawing", () => {
  it("keeps the step before and how far into the next it is", () => {
    const m = make();
    serve(m);
    m.update(MATCH.step * 2.5);
    expect(m.fraction).toBeCloseTo(0.5);
    expect(m.before.ball).not.toEqual(m.ball.pos);
  });
});
