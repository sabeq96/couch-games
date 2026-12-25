import { describe, expect, it } from "vite-plus/test";
import { CAT, RACE, Race } from "./race.ts";
import type { ItemKind, Kart } from "./kart.ts";
import { BLAST, JUMP, KART } from "./kart.ts";
import { ITEM } from "./items.ts";
import {
  BRIDGES,
  KICKERS,
  CHECKPOINTS,
  FENCE,
  PAD,
  PADS,
  POUNCE,
  SHORTCUT,
  TRACK,
  TRACK_LENGTH,
  cutAlong,
  cutPointAt,
  locate,
  offset,
  pointAt,
} from "./track.ts";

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
  place(k, along);
  race.update(0.01);
}

/** Teleports into each checkpoint in order (half way in), starting after the start line. */
function visit(race: Race, k: Kart, checkpoints: Array<number>): void {
  for (const c of checkpoints) {
    teleport(race, k, (c + 0.5) * SEG);
  }
}

const LAP = [1, 2, 3, 4, 5, 6, 7, 0];

describe("Race catch-up", () => {
  it("raises top speed by 4 % per place back, and only on the road", () => {
    const race = started(["a", "b", "c", "d"]);
    const speeds = ["a", "b", "c", "d"].map((id, i) => {
      place(kart(race, id), 40 - i * 8, 40);
      race.input(id, { button: "a", down: true });
      return id;
    });
    race.update(0.01);
    expect(race.standings()).toEqual(speeds);
    for (const k of race.karts) {
      k.speed = 30;
    }
    race.update(0.6);
    race.karts.forEach((k, i) => {
      expect(k.speed).toBeCloseTo(KART.maxSpeed * (1 + 0.04 * i));
    });
    const last = kart(race, "d");
    last.pos = offset(20, TRACK.width / 2 + 1.5).pos;
    last.speed = KART.offRoadMax;
    race.update(0.1);
    expect(last.behind).toBe(3);
    expect(last.speed).toBeCloseTo(KART.offRoadMax);
  });
});

function withBots(): Race {
  const race = new Race(["a", "b"], () => 0.5, ["x", "y"]);
  race.update(RACE.countdown);
  race.takeEvents();
  return race;
}

describe("Race with bots", () => {
  it("starts the bots in front of the players", () => {
    const race = new Race(["a", "b"], () => 0.5, ["x", "y"]);
    expect(race.karts.map((k) => k.id)).toEqual(["a", "b", "x", "y"]);
    expect(race.standings()).toEqual(["x", "y", "a", "b"]);
  });

  it("ends once every player has finished, without waiting for bots", () => {
    const race = withBots();
    for (const id of ["a", "b"]) {
      visit(race, kart(race, id), [...LAP, ...LAP, ...LAP]);
    }
    expect(race.phase).toBe("done");
    expect(
      race
        .result()
        .scores.map((s) => s.playerId)
        .slice(0, 2),
    ).toEqual(["a", "b"]);
  });

  it("a bot finishing does not start the 30 s limit", () => {
    const race = withBots();
    visit(race, kart(race, "x"), [...LAP, ...LAP, ...LAP]);
    race.update(RACE.finishTimeout + 1);
    expect(race.phase).toBe("racing");
  });

  it("gives no more catch-up speed beyond three places back", () => {
    const race = new Race(["a", "b", "c", "d", "e", "f"], () => 0.5);
    race.update(RACE.countdown);
    race.karts.forEach((k, i) => {
      place(k, 100 - i * 8, 40);
      race.input(k.id, { button: "a", down: true });
    });
    race.update(0.6);
    expect(kart(race, "f").behind).toBe(5);
    expect(kart(race, "f").speed).toBeCloseTo(KART.maxSpeed * 1.12);
  });
});

describe("Race countdown", () => {
  it("holds karts until GO, emits go once, then they move", () => {
    const race = new Race(["a", "b"], () => 0.5);
    race.input("a", { button: "a", down: true });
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
  it("steers by the stick's x, clamped, and sets the gas/brake flags", () => {
    const race = started();
    race.input("a", { stick: { x: 3, y: -1 } });
    race.input("a", { button: "b", down: true });
    expect(kart(race, "a").controls).toEqual({ steer: 1, gas: false, brake: true });
  });

  it("ignores unknown ids and malformed data without throwing", () => {
    const race = started();
    const before = structuredClone(race.karts.map((k) => k.controls));
    expect(() => {
      race.input("nobody", { stick: { x: 1, y: 0 } });
      race.input("a", null);
      race.input("a", { button: "x" });
      race.input("a", { stick: { x: "left", y: 0 } });
      race.input("a", { stick: null });
      race.input("a", { aim: { x: 1, y: 0 } });
      race.input("a", { button: "a", down: "yes" });
      race.input("a", { button: "x", down: true });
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
    race.input("a", { button: "a", down: true });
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

  it("fence keeps a kart driving straight out sideways inside and bumps it", () => {
    for (const side of [1, -1]) {
      const race = started();
      const a = kart(race, "a");
      place(a, 890);
      a.heading += (side * Math.PI) / 2;
      race.input("a", { button: "a", down: true });
      const bumps = [];
      for (let i = 0; i < 120; i++) {
        race.update(1 / 60);
        const { lateral } = locate(a.pos);
        expect(Math.abs(lateral)).toBeLessThanOrEqual(FENCE.offset - KART.radius + 1e-6);
        bumps.push(...race.takeEvents().filter((e) => e.type === "bump"));
      }
      expect(bumps.length).toBeGreaterThan(0);
      // Throttled to one per 0.3 s.
      expect(bumps.length).toBeLessThanOrEqual(Math.ceil(2 / 0.3));
      const contact = bumps[0];
      expect(contact.type === "bump" && locate(contact).lateral).toBeCloseTo(
        side * FENCE.offset,
        1,
      );
    }
  });

  it("nothing on the verge stops a kart: scenery is not solid", () => {
    const race = started();
    const a = kart(race, "a");
    const { pos, heading } = pointAt(200);
    const verge = TRACK.width / 2 + 1.5;
    place(a, 200);
    a.pos = {
      x: pos.x + Math.cos(heading + Math.PI / 2) * verge,
      y: pos.y + Math.sin(heading + Math.PI / 2) * verge,
    };
    race.input("a", { button: "a", down: true });
    race.update(2);
    expect(race.takeEvents().filter((e) => e.type === "bump")).toEqual([]);
    expect(a.speed).toBeCloseTo(KART.offRoadMax, 1);
    expect(locate(a.pos).lateral).toBeCloseTo(verge, 0);
  });
});

/** Puts a kart on the centre line at `along`, facing along the track, moving at `speed`. */
function place(k: Kart, along: number, speed = 0): void {
  const { pos, heading } = pointAt(along);
  k.pos = { x: pos.x, y: pos.y };
  k.heading = heading;
  k.speed = speed;
  k.along = (along + TRACK_LENGTH) % TRACK_LENGTH;
  k.cut = null;
}

/** Puts a kart `d` metres along the shortcut board, moving at `speed`. */
function onBoard(k: Kart, d: number, speed = 0): void {
  const { pos, heading } = cutPointAt(d);
  Object.assign(k, { pos: { ...pos }, heading, speed, along: cutAlong(d), cut: d });
}

function use(race: Race, k: Kart, item: ItemKind): void {
  k.item = item;
  race.input(k.id, { button: "x", down: true });
}

/** Leaves a trap of player `owner` on the road at `along`. */
function drop(race: Race, kind: "banana" | "bomb", along: number, owner = "a"): void {
  race.traps.push({ id: 99, kind, pos: pointAt(along).pos, along, cut: null, owner, age: 5 });
}

/** Puts a bomb `ahead` m in front of kart b, standing at `along` with `speed`, and returns b. */
function bombed(race: Race, along: number, ahead: number, speed: number): Kart {
  const b = kart(race, "b");
  place(kart(race, "a"), 300);
  place(b, along, speed);
  drop(race, "bomb", along + ahead);
  race.takeEvents();
  race.update(RACE.step);
  return b;
}

/** Puts `k` 4 m before box 0, heading at it at 10 m/s. */
function approachBox(race: Race, k: Kart): void {
  const { pos: box, along } = race.boxes[0];
  const { heading } = pointAt(along);
  Object.assign(k, { along: along - 4, cut: null });
  k.pos = { x: box.x - Math.cos(heading) * 4, y: box.y - Math.sin(heading) * 4 };
  k.heading = heading;
  k.speed = 10;
}

describe("Race mystery boxes", () => {
  it("gives an item, emits pickup and is gone for 4 s", () => {
    const race = started();
    const a = kart(race, "a");
    approachBox(race, a);
    race.update(0.5);
    expect(a.item).not.toBeNull();
    expect(race.takeEvents()).toContainEqual({ type: "pickup", kartId: "a", item: a.item });
    const left = race.boxes[0].respawn;
    expect(left).toBeGreaterThan(3.5);
    place(a, 0);
    race.update(left - 0.05);
    expect(race.boxes[0].respawn).toBeGreaterThan(0);
    race.update(0.1);
    expect(race.boxes[0].respawn).toBe(0);
  });

  it("breaks but leaves the held item when the kart already has one", () => {
    const race = started();
    const a = kart(race, "a");
    a.item = "shield";
    approachBox(race, a);
    race.update(0.5);
    expect(a.item).toBe("shield");
    expect(race.boxes[0].respawn).toBeGreaterThan(0);
    expect(race.takeEvents().filter((e) => e.type === "pickup")).toEqual([]);
  });
});

describe("Race items", () => {
  it("drops a banana behind; the owner reversing over it at once is not hit", () => {
    const race = started();
    const a = kart(race, "a");
    place(a, 20);
    use(race, a, "banana");
    expect(a.item).toBeNull();
    expect(race.takeEvents()).toContainEqual({ type: "use", kartId: "a", item: "banana" });
    expect(race.traps).toHaveLength(1);
    const trap = race.traps[0];
    expect(locate(trap.pos).along).toBeCloseTo(20 - ITEM.trapBack, 0);
    race.input("a", { button: "b", down: true });
    race.update(0.9);
    expect(a.spin).toBe(0);
    expect(race.traps).toHaveLength(1);
  });

  it("spins another kart that drives over a banana and removes it", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    place(a, 20);
    use(race, a, "banana");
    place(a, 60);
    place(b, 8, 12);
    race.takeEvents();
    race.update(1);
    expect(b.spin).toBeGreaterThan(0);
    expect(race.traps).toEqual([]);
    expect(race.takeEvents()).toContainEqual({
      type: "hit",
      kartId: "b",
      by: "banana",
      blocked: false,
    });
  });

  it("bomb pushes the kart away from it", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    place(a, 20);
    use(race, a, "bomb");
    const bomb = { ...race.traps[0].pos };
    place(a, 60);
    place(b, 8, 12);
    race.takeEvents();
    race.update(1);
    expect(race.takeEvents()).toContainEqual({
      type: "hit",
      kartId: "b",
      by: "bomb",
      blocked: false,
    });
    expect(race.traps).toEqual([]);
    const away = (b.pos.x - bomb.x) * b.push.x + (b.pos.y - bomb.y) * b.push.y;
    expect(away).toBeGreaterThan(0);
    expect(b.spin).toBe(0);
  });

  it("bomb throws the kart about 5 m, keeps a quarter of its speed and ignores its controls", () => {
    const race = started();
    const b = bombed(race, 30, 1, 12);
    expect(b.speed).toBeCloseTo(12 * BLAST.keep, 0);
    expect(b.hop).toBeGreaterThan(0);
    b.speed = 0;
    race.input("b", { button: "a", down: true });
    const from = { ...b.pos };
    race.update(BLAST.hopTime - 0.05);
    const thrown = Math.hypot(b.pos.x - from.x, b.pos.y - from.y);
    expect(thrown).toBeGreaterThan(4);
    expect(thrown).toBeLessThan(6);
    expect(b.speed).toBe(0);
    race.update(0.3);
    expect(b.hop).toBe(0);
    expect(b.speed).toBeGreaterThan(0);
  });

  it("a shield leaves a bombed kart where it is", () => {
    const race = started();
    kart(race, "b").shield = 5;
    const b = bombed(race, 30, 1, 0);
    expect(b.shield).toBe(0);
    expect(b.push).toEqual({ x: 0, y: 0 });
    expect(b.hop).toBe(0);
  });

  it("a bomb can throw a kart back into the hole in the board", () => {
    const race = started();
    const b = kart(race, "b");
    place(kart(race, "a"), 300);
    const edge = SHORTCUT.jump.lip + SHORTCUT.jump.gap;
    onBoard(b, edge + 2);
    const at = edge + 3;
    const { pos } = cutPointAt(at);
    race.traps.push({
      id: 99,
      kind: "bomb",
      pos,
      along: cutAlong(at),
      cut: at,
      owner: "a",
      age: 5,
    });
    race.update(0.5);
    expect(race.takeEvents()).toContainEqual({ type: "fall", kartId: "b" });
    expect(b.hop).toBe(0);
    race.update(JUMP.fallTime);
    expect(b.fall).toBe(0);
    expect(b.cut).toBeNull();
  });

  it("shield blocks one banana and is then gone", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    use(race, b, "shield");
    expect(b.shield).toBe(ITEM.shield);
    place(a, 20);
    use(race, a, "banana");
    place(a, 60);
    place(b, 8, 12);
    race.takeEvents();
    race.update(1);
    expect(race.takeEvents()).toContainEqual({
      type: "hit",
      kartId: "b",
      by: "banana",
      blocked: true,
    });
    expect(b.spin).toBe(0);
    expect(b.shield).toBe(0);
  });

  it("speed boosts the kart past maxSpeed while it lasts", () => {
    const race = started();
    const a = kart(race, "a");
    place(a, 0, KART.maxSpeed);
    use(race, a, "speed");
    expect(a.boost).toBe(ITEM.boost);
    race.input("a", { button: "a", down: true });
    race.update(0.5);
    expect(a.speed).toBeGreaterThan(KART.maxSpeed);
  });

  it("rocket from 2nd targets 1st and hits it", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    teleport(race, a, 30);
    teleport(race, b, 10);
    expect(race.standings()).toEqual(["a", "b"]);
    use(race, b, "rocket");
    expect(race.rockets).toHaveLength(1);
    expect(race.rockets[0].target).toBe("a");
    race.takeEvents();
    race.update(1);
    expect(race.takeEvents()).toContainEqual({
      type: "hit",
      kartId: "a",
      by: "rocket",
      blocked: false,
    });
    expect(a.spin).toBeGreaterThan(0);
    expect(race.rockets).toEqual([]);
  });

  it("rocket from 1st has no target, flies straight and expires after 4 s", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    teleport(race, a, 30);
    teleport(race, b, 10);
    use(race, a, "rocket");
    const rocket = race.rockets[0];
    expect(rocket.target).toBeNull();
    const heading = rocket.heading;
    race.update(1);
    expect(race.rockets[0].heading).toBe(heading);
    race.update(3.01);
    expect(race.rockets).toEqual([]);
  });

  it("long frame still hits banana", () => {
    const race = started();
    const a = kart(race, "a");
    place(a, 30, 24);
    race.input("a", { button: "a", down: true });
    drop(race, "banana", 36, "b");
    race.update(0.5);
    expect(race.takeEvents()).toContainEqual({
      type: "hit",
      kartId: "a",
      by: "banana",
      blocked: false,
    });
  });

  it("keeps at most 12 traps, dropping the oldest", () => {
    const race = started();
    const a = kart(race, "a");
    use(race, a, "banana");
    const oldest = race.traps[0].id;
    for (let i = 0; i < 12; i++) {
      use(race, a, "banana");
    }
    expect(race.traps).toHaveLength(ITEM.maxTraps);
    expect(race.traps.map((t) => t.id)).not.toContain(oldest);
  });

  it("ignores the item button during the countdown", () => {
    const race = new Race(["a", "b"], () => 0.5);
    const a = kart(race, "a");
    use(race, a, "banana");
    expect(a.item).toBe("banana");
    expect(race.traps).toEqual([]);
    expect(race.takeEvents()).toEqual([]);
  });
});

/** Puts `k` on the first boost pad, `aside` m to its right, at top speed on gas, and steps once. */
function onPad(race: Race, k: Kart, aside = 0): void {
  place(k, PADS[0].along, KART.maxSpeed);
  k.pos = offset(PADS[0].along, PADS[0].lateral + aside).pos;
  race.input(k.id, { button: "a", down: true });
  race.update(RACE.step);
}

describe("Race boost pads", () => {
  it("drive a kart past maxSpeed for a second, then it settles back", () => {
    const race = started();
    const a = kart(race, "a");
    onPad(race, a);
    race.update(0.5);
    expect(a.speed).toBeGreaterThan(KART.maxSpeed + 5);
    race.update(1.5);
    expect(a.boost).toBe(0);
    expect(a.speed).toBeLessThan(KART.maxSpeed * (1 + KART.catchUp) + 0.1);
  });

  it("do nothing for a kart passing beside them", () => {
    const race = started();
    const a = kart(race, "a");
    onPad(race, a, PAD.width / 2 + KART.radius + 0.1);
    expect(a.boost).toBe(0);
  });

  it("do nothing for an airborne kart", () => {
    const race = started();
    const a = kart(race, "a");
    a.air = 1;
    onPad(race, a);
    expect(a.boost).toBe(0);
  });

  it("never shorten a longer speed item", () => {
    const race = started();
    const a = kart(race, "a");
    a.boost = ITEM.boost;
    onPad(race, a);
    expect(a.boost).toBeCloseTo(ITEM.boost - RACE.step);
  });
});

describe("Race kicker", () => {
  it("throws a kart into the air without dropping it anywhere", () => {
    const race = started();
    const a = kart(race, "a");
    place(a, KICKERS[0] - 10, KART.maxSpeed);
    race.input("a", { button: "a", down: true });
    race.update(3);
    const types = race.takeEvents().map((e) => e.type);
    expect(types).toContain("jump");
    expect(types).not.toContain("fall");
  });
});

const { lip, gap } = SHORTCUT.jump;

/** Drives a kart off the board's jump at `share` of top speed; returns what happened to it. */
function jump(share: number) {
  const race = started();
  const a = kart(race, "a");
  onBoard(a, lip - 0.1, KART.maxSpeed * share);
  race.input("a", { button: "a", down: true });
  race.update(3);
  return { a, types: race.takeEvents().map((e) => e.type) };
}

describe("Race shortcut", () => {
  it("is taken by a kart that drives off the road onto the board", () => {
    const race = started();
    const a = kart(race, "a");
    const { pos, heading } = cutPointAt(35);
    place(a, SHORTCUT.from + 20, KART.maxSpeed);
    Object.assign(a, { pos, heading, along: SHORTCUT.from + 20 });
    race.input("a", { button: "a", down: true });
    race.update(0.2);
    expect(a.cut).toBeGreaterThan(35);
    expect(a.along).toBeCloseTo(cutAlong(a.cut!));
  });

  it("is cleared at top speed, and the kart comes back onto the road past it", () => {
    const race = started();
    const a = kart(race, "a");
    visit(race, a, [1, 2]);
    onBoard(a, lip - 12, KART.maxSpeed);
    race.input("a", { button: "a", down: true });
    for (let i = 0; i < 600 && a.cut !== null; i++) {
      race.update(0.01);
    }
    const types = race.takeEvents().map((e) => e.type);
    expect(types).toContain("jump");
    expect(types).not.toContain("fall");
    expect(a.cut).toBeNull();
    expect(a.along).toBeGreaterThan(SHORTCUT.from + (lip + gap));
    // The checkpoints under the board's stretch are passed.
    expect(a.nextCheckpoint).toBe(4);
  });

  it("lands a boosted kart, which flies past the end of the board, without a fall", () => {
    const { a, types } = jump(1.5);
    expect(types).not.toContain("fall");
    expect(a.cut).toBeNull();
  });

  it("needs about 70 % of top speed to clear the hole", () => {
    expect(jump(0.62).types).toContain("fall");
    expect(jump(0.78).types).not.toContain("fall");
  });

  it("drops a slow kart, which starts again before the shortcut at speed 0 with its item", () => {
    const race = started();
    const a = kart(race, "a");
    a.item = "banana";
    onBoard(a, lip - 4, 10);
    race.update(1.7);
    expect(race.takeEvents().map((e) => e.type)).toEqual(["jump", "fall"]);
    expect(a.fall).toBeGreaterThan(0);
    race.update(1);
    expect(race.takeEvents()).toContainEqual({ type: "respawn", kartId: "a" });
    const spot = pointAt(SHORTCUT.from - JUMP.respawnBack);
    expect(a.pos.x).toBeCloseTo(spot.pos.x, 5);
    expect(a.pos.y).toBeCloseTo(spot.pos.y, 5);
    expect(a.heading).toBeCloseTo(spot.heading, 5);
    expect(a.speed).toBe(0);
    expect(a.cut).toBeNull();
    expect([a.air, a.fall, a.spin]).toEqual([0, 0, 0]);
    expect(a.item).toBe("banana");
  });

  it("drops a kart that drives off the side of the board", () => {
    const race = started();
    const a = kart(race, "a");
    onBoard(a, 50, 12);
    a.heading += Math.PI / 2;
    race.update(1);
    expect(race.takeEvents()).toContainEqual({ type: "fall", kartId: "a" });
  });

  it("drops a grounded kart reversing into the hole", () => {
    const race = started();
    const a = kart(race, "a");
    onBoard(a, lip + gap + 1, -4);
    race.input("a", { button: "b", down: true });
    race.update(0.6);
    expect(race.takeEvents()).toContainEqual({ type: "fall", kartId: "a" });
  });

  it("leaves a falling kart where it is, past bumps and traps", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    onBoard(a, lip + 2);
    race.update(RACE.step);
    expect(a.fall).toBeGreaterThan(0);
    const at = { ...a.pos };
    onBoard(b, lip + 2);
    race.traps.push({
      id: 99,
      kind: "banana",
      pos: { ...at },
      along: a.along,
      cut: a.cut,
      owner: "b",
      age: 5,
    });
    race.update(0.1);
    expect(a.pos).toEqual(at);
    expect(a.spin).toBe(0);
    expect(race.traps).toHaveLength(1);
  });

  it("is flown over by a kart in the air, but a rocket still hits it", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    onBoard(a, lip - 1, 24);
    race.update(0.1);
    expect(a.air).toBeGreaterThan(0);
    race.rockets.push({
      id: 99,
      pos: { ...a.pos },
      heading: a.heading,
      along: a.along,
      owner: b.id,
      target: a.id,
      age: 0,
    });
    race.update(RACE.step);
    expect(race.takeEvents()).toContainEqual({
      type: "hit",
      kartId: "a",
      by: "rocket",
      blocked: false,
    });
    expect(a.spin).toBeGreaterThan(0);
  });

  it("neither skips nor double-counts checkpoints and laps over a respawn", () => {
    const race = started();
    const a = kart(race, "a");
    visit(race, a, [1, 2]);
    onBoard(a, lip - 4, 10);
    race.update(3);
    expect(race.takeEvents().map((e) => e.type)).toEqual(["jump", "fall", "respawn"]);
    visit(race, a, [3, 4, 5, 6, 7, 0]);
    expect([a.lap, a.nextCheckpoint]).toEqual([1, 1]);
    visit(race, a, LAP);
    expect(a.lap).toBe(2);
    expect(race.takeEvents().filter((e) => e.type === "lap")).toHaveLength(2);
  });
});

describe("Race bridge", () => {
  it("keeps karts on the bridge and under it out of each other's way", () => {
    const race = started();
    const [a, b] = [kart(race, "a"), kart(race, "b")];
    place(a, BRIDGES[0].under);
    place(b, BRIDGES[0].over);
    race.update(0.05);
    expect(race.takeEvents()).toEqual([]);
    place(b, 300);
    drop(race, "banana", BRIDGES[0].over);
    place(a, BRIDGES[0].under);
    race.update(0.05);
    expect(a.spin).toBe(0);
    expect(race.traps).toHaveLength(1);
  });

  it("carries a kart through the crossing on its own road", () => {
    for (const at of [BRIDGES[0].under, BRIDGES[0].over]) {
      const race = started();
      const a = kart(race, "a");
      place(a, at - 20, KART.maxSpeed);
      race.input("a", { button: "a", down: true });
      race.update(1.6);
      expect(a.along).toBeGreaterThan(at + 5);
      expect(a.along).toBeLessThan(at + 30);
    }
  });
});

/** A race with the cat about to jump, kart a `lateral` m off the middle of its corner. */
function pounced(lateral: number) {
  const race = started();
  const a = kart(race, "a");
  place(a, POUNCE.along);
  a.pos = offset(POUNCE.along, lateral).pos;
  race.cat = { phase: "warn", left: 0.01, side: POUNCE.side };
  return { race, a };
}

describe("Race cat", () => {
  it("rests, warns, jumps and rests again on the other side", () => {
    const race = started();
    const phases: Array<string> = [];
    for (let t = 0; t < CAT.rest[1] + CAT.warn + CAT.out + 0.1; t += 0.1) {
      race.update(0.1);
      for (const e of race.takeEvents()) {
        if (e.type === "cat") {
          phases.push(e.phase);
        }
      }
    }
    expect(phases).toEqual(["warn", "out"]);
    expect(race.cat.phase).toBe("rest");
    expect(race.cat.side).toBe(-POUNCE.side);
    expect(race.cat.left).toBeGreaterThan(CAT.rest[0] - 0.5);
  });

  it("spins a kart on the half it lands on, once a jump", () => {
    const { race, a } = pounced(POUNCE.side * 3);
    race.update(0.01);
    race.update(CAT.leap + 0.1);
    race.update(0.1);
    const hits = race.takeEvents().filter((e) => e.type === "hit");
    expect(hits).toEqual([{ type: "hit", kartId: "a", by: "cat", blocked: false }]);
    expect(a.spin).toBeGreaterThanOrEqual(0);
  });

  it("misses the far half", () => {
    const { race, a } = pounced(-POUNCE.side * 3);
    race.update(0.01);
    race.update(CAT.leap + 0.1);
    expect(race.takeEvents().filter((e) => e.type === "hit")).toEqual([]);
    expect(a.spin).toBe(0);
  });

  it("misses while the cat is still in the air", () => {
    const { race, a } = pounced(POUNCE.side * 3);
    race.update(0.01);
    race.update(0.1);
    expect(a.spin).toBe(0);
  });

  it("is stopped by a shield", () => {
    const { race, a } = pounced(POUNCE.side * 3);
    a.shield = 5;
    race.update(0.01);
    race.update(CAT.leap + 0.1);
    expect(a.spin).toBe(0);
    expect(a.shield).toBe(0);
  });
});
