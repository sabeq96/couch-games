import { describe, expect, it } from "vite-plus/test";
import type { PirateMatch } from "./match.ts";
import { LAYOUTS, LAYOUT_IDS, SEA } from "./sea.ts";
import { PIRATES } from "./ship.ts";
import { get, ofType, place, run, seeded, started } from "./testing.ts";

const STEP = PIRATES.step;
const press = (m: PirateMatch, id: string, button: "a" | "b", down: boolean) =>
  m.input(id, { button, down });

/** Fires from `id` toward `angle` (from its right side). */
function fire(m: PirateMatch, id: string, x: number, y: number): void {
  press(m, id, "a", true);
  m.input(id, { aim: { x, y } });
  press(m, id, "a", false);
}

/** Rams the still "b" from the left at `speed`, and lets go of B. */
function ram(m: PirateMatch, speed: number) {
  const { pos } = get(m, "b");
  const a = place(m, "a", pos.x - 2 * PIRATES.radius - 0.05, pos.y);
  a.ram = 1;
  press(m, "a", "b", true);
  a.vel = { x: speed, y: 0 };
  a.ramTime = PIRATES.ram.full; // as fast as it gets, so the speed is not pulled down
  const events = run(m, 0.05, () => !a.ramming);
  press(m, "a", "b", false);
  return ofType(events, "hit");
}

/** "a" sinks "b" at the middle. */
function sink(m: PirateMatch): void {
  get(m, "b").health = 1;
  place(m, "b", 0, 0, Math.PI / 2);
  ram(m, 9);
  expect(get(m, "b").sunk).toBeGreaterThan(0);
}

describe("start", () => {
  it("counts down, then lets everyone sail", () => {
    const m = started(["a", "b"]);
    expect(m.phase).toBe("sail");
    m.input("a", { stick: { x: 1, y: 0 } });
    const { x } = get(m, "a").pos;
    run(m, 1);
    expect(get(m, "a").pos.x).not.toBeCloseTo(x);
  });

  it.each([1, 2, 3, 4, 5, 6])("sets %s ships apart and clear of islands", (count) => {
    for (const layout of LAYOUT_IDS) {
      for (let seed = 0; seed < 20; seed++) {
        const m = started(
          Array.from({ length: count }, (_, i) => `p${i}`),
          layout,
          seeded(seed),
        );
        m.ships.forEach((s, i) => {
          for (const island of LAYOUTS[layout].islands) {
            const d = Math.hypot(s.pos.x - island.pos.x, s.pos.y - island.pos.y);
            expect(d).toBeGreaterThan(island.radius + PIRATES.radius);
          }
          for (const o of m.ships.slice(i + 1)) {
            expect(Math.hypot(s.pos.x - o.pos.x, s.pos.y - o.pos.y)).toBeGreaterThan(5);
          }
        });
      }
    }
  });
});

describe("shots", () => {
  it("do 1 damage and a small bump", () => {
    const m = started(["a", "b"]);
    place(m, "a", 0, 0);
    const b = place(m, "b", 0, 6);
    fire(m, "a", 0, 1);
    const hits = ofType(run(m, 1), "hit");
    expect(hits).toMatchObject([{ by: "a", to: "b", kind: "shot", damage: 1 }]);
    expect(b.health).toBe(4);
    expect(b.pos.y).toBeGreaterThan(6);
    expect(m.shots).toEqual([]);
  });

  it("are stopped by an island", () => {
    const m = started(["a", "b"]);
    const { pos, radius } = LAYOUTS.tropic.islands[0];
    place(m, "a", pos.x - radius - 3, pos.y, Math.PI / 2);
    place(m, "b", pos.x + radius + 3, pos.y);
    fire(m, "a", 1, 0);
    const events = run(m, 2);
    expect(ofType(events, "splash")).toHaveLength(1);
    expect(ofType(events, "hit")).toEqual([]);
  });

  it("are gone after 14 m", () => {
    const m = started(["a"]);
    place(m, "a", -10, 0, Math.PI / 2);
    fire(m, "a", 1, 0);
    const [splash] = ofType(run(m, 2), "splash");
    const flown = splash.pos.x + 10 - PIRATES.radius;
    expect(Math.abs(flown - PIRATES.shot.range)).toBeLessThan(0.2);
  });

  it("need 1.5 s to reload", () => {
    const m = started(["a"]);
    place(m, "a", 0, 0);
    fire(m, "a", 0, 1);
    run(m, 1.4);
    fire(m, "a", 0, 1);
    expect(ofType(m.takeEvents(), "fire")).toEqual([]);
    run(m, 0.2);
    fire(m, "a", 0, 1);
    expect(ofType(m.takeEvents(), "fire")).toHaveLength(1);
  });

  it("forget the aim of the last one", () => {
    const m = started(["a", "b"]);
    place(m, "a", 0, 0);
    place(m, "b", 0, -10);
    fire(m, "a", 0, 1);
    run(m, 2);
    press(m, "a", "a", true);
    press(m, "a", "a", false);
    expect(ofType(m.takeEvents(), "fire")[0].angle).toBeCloseTo(-Math.PI / 2);
  });
});

describe("rams", () => {
  it("do more damage and push harder when faster, and send the rammer back", () => {
    const pushed = [9, 12, 17].map((speed) => {
      const m = started(["a", "b"]);
      const b = place(m, "b", 0, 0, Math.PI / 2);
      const hits = ram(m, speed);
      expect(hits).toHaveLength(1);
      expect(b.health).toBe(PIRATES.health - hits[0].damage);
      expect(get(m, "a").vel.x).toBeCloseTo(-PIRATES.ram.bounce);
      return [hits[0].damage, b.vel.x];
    });
    expect(pushed.map(([damage]) => damage)).toEqual([1, 2, 3]);
    expect(pushed[1][1]).toBeGreaterThan(pushed[0][1]);
    expect(pushed[2][1]).toBeGreaterThan(pushed[1][1]);
  });

  it("chain freely: four short ones leave 1 health, a shot then sinks", () => {
    const m = started(["a", "b"]);
    const b = place(m, "b", 0, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      place(m, "b", 0, 0, Math.PI / 2);
      expect(ram(m, 9)).toHaveLength(1);
    }
    expect(m.time).toBeLessThan(1);
    expect(b.health).toBe(1);
    place(m, "a", 0, 0);
    place(m, "b", 0, 6);
    fire(m, "a", 0, 1);
    expect(ofType(run(m, 1), "sink")).toMatchObject([{ id: "b", by: "a" }]);
  });

  it("hit both ships bow to bow", () => {
    const m = started(["a", "b"]);
    const b = place(m, "b", 0, 0, Math.PI);
    press(m, "b", "b", true);
    b.vel = { x: -9, y: 0 };
    expect(ram(m, 9).map((h) => h.to)).toEqual(expect.arrayContaining(["a", "b"]));
    expect(get(m, "a").vel.x).toBeLessThan(0);
    expect(b.vel.x).toBeGreaterThan(0);
  });

  it("need the bow and B", () => {
    const m = started(["a", "b"]);
    place(m, "b", 0, 0);
    const a = place(m, "a", 2.3, 0, 0); // stern first
    press(m, "a", "b", true);
    a.vel = { x: -9, y: 0 };
    expect(ofType(run(m, 0.1), "hit")).toEqual([]);
    press(m, "a", "b", false);
    place(m, "a", -2.5, 0, 0).vel = { x: 9, y: 0 };
    const events = run(m, 0.2);
    expect(ofType(events, "hit")).toEqual([]);
    expect(get(m, "b").pos.x - a.pos.x).toBeGreaterThan(2 * PIRATES.radius - 0.05);
  });
});

it("sails again within 0.5 s of the last of several hits", () => {
  const m = started(["a", "b"]);
  const b = get(m, "b");
  for (let i = 0; i < 3; i++) {
    place(m, "b", 0, 0, Math.PI / 2);
    ram(m, 9);
    expect(b.stunned).toBeLessThanOrEqual(0.5);
  }
  m.input("b", { stick: { x: 0, y: -1 } });
  const { heading } = b;
  run(m, 0.5 + STEP);
  expect(b.stunned).toBe(0);
  expect(b.heading).not.toBe(heading);
});

describe("sinking", () => {
  it("brings the ship back after 2 s, whole", () => {
    const m = started(["a", "b"]);
    sink(m);
    place(m, "a", 15, 0);
    const b = get(m, "b");
    b.ram = 0;
    run(m, 1.9);
    expect(b.sunk).toBeGreaterThan(0);
    expect(ofType(run(m, 0.2), "return")).toEqual([{ type: "return", id: "b" }]);
    expect([b.health, b.ram, b.sunk]).toEqual([5, 1, 0]);
    expect(Math.hypot(b.pos.x, b.pos.y)).toBeCloseTo(0);
  });

  it("takes it out of the game: no hits, no firing, no ramming", () => {
    const m = started(["a", "b", "c"]);
    place(m, "c", 20, 0);
    sink(m);
    m.takeEvents();
    place(m, "a", 0, -5);
    fire(m, "a", 0, 1);
    fire(m, "b", 0, 1);
    press(m, "b", "b", true);
    const events = run(m, 1);
    expect(ofType(events, "hit")).toEqual([]);
    expect(ofType(events, "fire").map((e) => e.by)).toEqual(["a"]);
    expect(get(m, "b").ramming).toBe(false);
  });

  it("finds a free place when the middle is taken", () => {
    const m = started(["a", "b", "c", "d", "e", "f"]);
    sink(m);
    const spots = [
      [0, 0],
      [2.6, 0],
      [-2.6, 0],
      [0, 2.6],
      [0, -2.6],
    ];
    const others = ["a", "c", "d", "e", "f"];
    run(m, 2.1, () => {
      others.forEach((id, i) => place(m, id, spots[i][0], spots[i][1]));
      return get(m, "b").sunk === 0;
    });
    const b = get(m, "b");
    expect(b.sunk).toBe(0);
    for (const id of others) {
      const o = get(m, id);
      expect(Math.hypot(o.pos.x - b.pos.x, o.pos.y - b.pos.y)).toBeGreaterThanOrEqual(2.4 - 1e-6);
    }
  });
});

it("ignores input it does not understand", () => {
  const m = started(["a", "b"]);
  const before = JSON.stringify(m.ships);
  const bad = [
    null,
    {},
    7,
    "a",
    { stick: null },
    { stick: { x: Number.NaN, y: 0 } },
    { stick: { x: 1 } },
    { aim: "x" },
    { aim: { x: Infinity, y: 0 } },
    { button: "a" },
    { button: "x", down: true },
    { button: "b", down: 1 },
  ];
  for (const data of bad) {
    m.input("a", data);
  }
  m.input("nobody", { stick: { x: 1, y: 0 } });
  expect(JSON.stringify(m.ships)).toBe(before);
  m.input("a", { stick: { x: 30, y: 40 } });
  expect(get(m, "a").stick).toEqual({ x: 0.6, y: 0.8 });
});

it.each(LAYOUT_IDS)("%s: 20 wild matches stay finite, on the map and off the islands", (layout) => {
  const ids = ["a", "b", "c", "d", "e", "f"];
  for (let seed = 0; seed < 20; seed++) {
    const random = seeded(seed);
    const m = started(ids, layout, random);
    let bad = 0;
    for (let i = 0; i < 120 * 30 && m.phase === "sail"; i++) {
      for (const id of ids) {
        const r = random();
        if (r < 0.04) {
          const a = random() * 7;
          const point = { x: Math.cos(a), y: Math.sin(a) };
          m.input(id, r < 0.03 ? { stick: point } : { aim: point });
        } else if (r < 0.1) {
          press(m, id, random() < 0.5 ? "a" : "b", random() < 0.6);
        }
      }
      m.update(1 / 30);
      for (const s of m.ships) {
        const inside = LAYOUTS[layout].islands.some(
          (o) =>
            Math.hypot(s.pos.x - o.pos.x, s.pos.y - o.pos.y) < o.radius + PIRATES.radius - 0.05,
        );
        const off =
          Math.abs(s.pos.x) > SEA.width / 2 - PIRATES.radius + 1e-6 ||
          Math.abs(s.pos.y) > SEA.height / 2 - PIRATES.radius + 1e-6;
        const finite = Number.isFinite(s.pos.x + s.pos.y + s.vel.x + s.vel.y + s.heading);
        if (inside || off || !finite) {
          bad++;
        }
      }
    }
    expect(bad).toBe(0);
  }
});
