import { describe, expect, it } from "vite-plus/test";
import { RACE, Race } from "./race.ts";
import type { Kart } from "./kart.ts";
import { KART } from "./kart.ts";
import { CHECKPOINTS, SCENERY, TRACK_LENGTH, pointAt } from "./track.ts";

const SEG = TRACK_LENGTH / CHECKPOINTS;

function started(ids: Array<string> = ["a", "b"]): Race {
  const race = new Race(ids, () => 0.5);
  race.update(RACE.countdown);
  race.takeEvents();
  return race;
}

function kart(race: Race, id: string): Kart {
  const k = race.karts.find((x) => x.id === id);
  if (!k) {
    throw new Error(`no kart ${id}`);
  }
  return k;
}

/** Teleports a kart to the centre line at `along`, stopped, and runs one short frame. */
function teleport(race: Race, k: Kart, along: number): void {
  const { pos, heading } = pointAt(along);
  k.pos = { x: pos.x, y: pos.y };
  k.heading = heading;
  k.speed = 0;
  race.update(0.01);
}

/** Teleports through the middle of each checkpoint in order, starting after the start line. */
function visit(race: Race, k: Kart, checkpoints: Array<number>): void {
  for (const c of checkpoints) {
    teleport(race, k, (c + 0.5) * SEG);
  }
}

const LAP = [1, 2, 3, 4, 5, 6, 7, 0];

describe("Race countdown", () => {
  it("holds karts until GO, emits go once, then they move", () => {
    const race = new Race(["a", "b"], () => 0.5);
    race.input("a", { button: "gas", down: true });
    const start = { ...kart(race, "a").pos };
    race.update(2.9);
    expect(race.phase).toBe("countdown");
    expect(kart(race, "a").pos).toEqual(start);
    expect(race.takeEvents()).toEqual([]);
    race.update(0.2);
    expect(race.phase).toBe("racing");
    race.update(1);
    expect(race.takeEvents().filter((e) => e.type === "go")).toHaveLength(1);
    expect(kart(race, "a").pos).not.toEqual(start);
  });
});

describe("Race input", () => {
  it("sets tilt clamped and gas/brake flags", () => {
    const race = started();
    race.input("a", { tilt: 3 });
    race.input("a", { button: "brake", down: true });
    expect(kart(race, "a").controls).toEqual({ tilt: 1, gas: false, brake: true });
  });

  it("ignores unknown ids and malformed data without throwing", () => {
    const race = started();
    const before = structuredClone(race.karts.map((k) => k.controls));
    expect(() => {
      race.input("nobody", { tilt: 1 });
      race.input("a", null);
      race.input("a", { button: "x" });
      race.input("a", { tilt: "left" });
      race.input("a", { button: "gas", down: "yes" });
      race.input("a", { button: "item", down: true });
    }).not.toThrow();
    expect(race.karts.map((k) => k.controls)).toEqual(before);
  });
});

describe("Race laps", () => {
  it("counts a lap after passing every checkpoint and finishes after 3", () => {
    const race = started();
    const a = kart(race, "a");
    visit(race, a, LAP);
    expect(a.lap).toBe(1);
    expect(race.takeEvents()).toContainEqual({ type: "lap", kartId: "a", lap: 1 });
    visit(race, a, [...LAP, ...LAP]);
    expect(a.lap).toBe(RACE.laps);
    expect(a.finishedAt).not.toBeNull();
    expect(race.takeEvents()).toContainEqual({ type: "finish", kartId: "a", place: 1 });
  });

  it("reversing over the line and driving forward again does not count a lap", () => {
    const race = started();
    const a = kart(race, "a");
    visit(race, a, LAP);
    expect(a.lap).toBe(1);
    visit(race, a, [7, 0, 7, 0]);
    expect(a.lap).toBe(1);
  });

  it("skipping checkpoints does not advance past the missed one", () => {
    const race = started();
    const a = kart(race, "a");
    visit(race, a, [1, 2, 6]);
    expect(a.nextCheckpoint).toBe(3);
  });
});

describe("Race standings", () => {
  it("ranks a kart one checkpoint ahead above", () => {
    const race = started();
    visit(race, kart(race, "a"), [1, 2]);
    visit(race, kart(race, "b"), [1, 2, 3]);
    expect(race.standings()).toEqual(["b", "a"]);
  });

  it("ranks a finished kart above unfinished ones", () => {
    const race = started(["a", "b", "c"]);
    visit(race, kart(race, "b"), [1, 2, 3]);
    visit(race, kart(race, "c"), [...LAP, ...LAP, ...LAP]);
    expect(race.standings()).toEqual(["c", "b", "a"]);
  });
});

describe("Race wrong way", () => {
  it("flags driving against the track after 1 s and clears on turning around", () => {
    const race = started();
    const a = kart(race, "a");
    const { pos, heading } = pointAt(50);
    a.pos = { x: pos.x, y: pos.y };
    a.heading = heading + Math.PI;
    a.speed = 10;
    race.input("a", { button: "gas", down: true });
    race.update(1.5);
    expect(race.wrongWay("a")).toBe(true);
    a.heading += Math.PI;
    race.update(0.5);
    expect(race.wrongWay("a")).toBe(false);
    expect(race.wrongWay("nobody")).toBe(false);
  });
});

describe("Race end", () => {
  it("ends 30 s after the first finisher and ranks by standings", () => {
    const race = started();
    visit(race, kart(race, "a"), [...LAP, ...LAP, ...LAP]);
    race.takeEvents();
    race.update(RACE.finishTimeout - 1);
    expect(race.phase).toBe("racing");
    race.update(1.01);
    expect(race.phase).toBe("done");
    race.update(1);
    expect(race.takeEvents().filter((e) => e.type === "end")).toHaveLength(1);
    expect(race.result()).toEqual({
      scores: [
        { playerId: "a", score: 1 },
        { playerId: "b", score: 2 },
      ],
    });
  });

  it("ends when every kart has finished", () => {
    const race = started();
    visit(race, kart(race, "a"), [...LAP, ...LAP, ...LAP]);
    visit(race, kart(race, "b"), [...LAP, ...LAP, ...LAP]);
    expect(race.phase).toBe("done");
    const events = race.takeEvents();
    expect(events).toContainEqual({ type: "finish", kartId: "b", place: 2 });
    expect(events.filter((e) => e.type === "end")).toHaveLength(1);
  });
});

describe("Race collisions", () => {
  it("overlapping karts end separated, pushed apart and slowed", () => {
    const race = started();
    const a = kart(race, "a");
    const b = kart(race, "b");
    const { pos } = pointAt(50);
    a.pos = { x: pos.x, y: pos.y };
    b.pos = { x: pos.x + 1, y: pos.y };
    a.speed = 10;
    b.speed = 10;
    race.update(RACE.step);
    const dx = b.pos.x - a.pos.x;
    const dy = b.pos.y - a.pos.y;
    expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(2 * KART.radius - 1e-6);
    expect(a.push.x * dx + a.push.y * dy).toBeLessThan(0);
    expect(b.push.x * dx + b.push.y * dy).toBeGreaterThan(0);
    expect(a.speed).toBeCloseTo(10 * RACE.bumpKeep, 1);
    expect(b.speed).toBeCloseTo(10 * RACE.bumpKeep, 1);
    const bumps = race.takeEvents().filter((e) => e.type === "bump");
    expect(bumps).toHaveLength(1);
  });

  it("emits at most one bump per pair per 0.3 s", () => {
    const race = started();
    const a = kart(race, "a");
    const b = kart(race, "b");
    const { pos } = pointAt(50);
    for (let i = 0; i < 3; i++) {
      a.pos = { x: pos.x, y: pos.y };
      b.pos = { x: pos.x + 1, y: pos.y };
      race.update(0.05);
    }
    expect(race.takeEvents().filter((e) => e.type === "bump")).toHaveLength(1);
  });

  it("kart never ends inside a tree", () => {
    const race = started();
    const a = kart(race, "a");
    const tree = SCENERY[0];
    a.pos = { x: tree.pos.x - 6, y: tree.pos.y };
    a.heading = 0;
    race.input("a", { button: "gas", down: true });
    let closest = Infinity;
    for (let i = 0; i < 120; i++) {
      race.update(1 / 60);
      closest = Math.min(closest, Math.hypot(a.pos.x - tree.pos.x, a.pos.y - tree.pos.y));
    }
    expect(closest).toBeGreaterThanOrEqual(KART.radius + tree.radius - 1e-6);
    expect(closest).toBeLessThan(KART.radius + tree.radius + 0.5);
  });
});
