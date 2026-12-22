import { describe, expect, it } from "vite-plus/test";
import { LAYOUTS, RINGS, drumsAt } from "./arena.ts";
import type { LayoutId } from "./arena.ts";
import { SumoMatch } from "./match.ts";
import type { SumoEvent } from "./match.ts";
import type { PickupKind } from "./pickups.ts";
import { SUMO, radiusOf } from "./sumo.ts";
import type { Wrestler } from "./sumo.ts";

const STEP = SUMO.step;
const TOUCHING = 2 * SUMO.radius;

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A match whose first fight has just begun. "gate" keeps the middle of the platform empty. */
function fight(ids: Array<string> = ["a", "b"], layout: LayoutId = "gate"): SumoMatch {
  const m = new SumoMatch(ids, () => 0.5);
  m.layout = layout;
  m.update(SUMO.countdown);
  expect(m.phase).toBe("fight");
  m.takeEvents();
  return m;
}

function get(m: SumoMatch, id: string): Wrestler {
  return m.wrestlers.find((w) => w.id === id)!;
}

function place(m: SumoMatch, id: string, x: number, y: number, heading = 0): Wrestler {
  return Object.assign(get(m, id), { pos: { x, y }, vel: { x: 0, y: 0 }, heading, mode: "walk" });
}

const speed = (w: Wrestler) => Math.hypot(w.vel.x, w.vel.y);
const fromCentre = (w: Wrestler) => Math.hypot(w.pos.x, w.pos.y);
const dash = (m: SumoMatch, id: string, down: boolean) => m.input(id, { button: "dash", down });
const stick = (m: SumoMatch, id: string, x: number, y: number) => m.input(id, { stick: { x, y } });

/** Charges for `held` s, then lets go. */
function launch(m: SumoMatch, id: string, held: number): void {
  dash(m, id, true);
  m.update(held);
  dash(m, id, false);
}

/** Puts `id` in a roll at full launch speed toward `heading`. */
function roll(m: SumoMatch, id: string, x: number, y: number, heading: number): Wrestler {
  const w = place(m, id, x, y, heading);
  dash(m, id, true);
  dash(m, id, false);
  const v = SUMO.launch.max;
  w.vel = { x: Math.cos(heading) * v, y: Math.sin(heading) * v };
  w.power = 1;
  return w;
}

/** Steps until `done` or `limit` s, collecting events. */
function run(m: SumoMatch, limit: number, done: () => boolean = () => false): Array<SumoEvent> {
  const events: Array<SumoEvent> = [];
  for (let t = 0; t < limit && !done(); t += STEP) {
    m.update(STEP);
    events.push(...m.takeEvents());
  }
  return events;
}

const ofType = <T extends SumoEvent["type"]>(events: Array<SumoEvent>, type: T) =>
  events.filter((e): e is Extract<SumoEvent, { type: T }> => e.type === type);

/** Drops everyone but `winner` off the platform at once. */
function knockOutAllBut(m: SumoMatch, winner: string | null): void {
  for (const w of m.wrestlers) {
    if (w.id !== winner) {
      w.pos = { x: 50, y: 0 };
    }
  }
  m.update(STEP);
}

function expectFinite(m: SumoMatch): void {
  for (const w of m.wrestlers) {
    for (const [key, value] of Object.entries({ ...w, ...w.pos, vx: w.vel.x, vy: w.vel.y })) {
      if (typeof value === "number") {
        expect(Number.isFinite(value), `${w.id}.${key}`).toBe(true);
      }
    }
  }
}

describe("countdown", () => {
  it("holds everyone still, facing the centre, then fights", () => {
    const m = new SumoMatch(["a", "b", "c"], () => 0.5);
    stick(m, "a", 1, 0);
    const before = structuredClone(m.wrestlers.map((w) => w.pos));
    m.update(SUMO.countdown - 2 * STEP);
    expect(m.phase).toBe("countdown");
    expect(m.wrestlers.map((w) => w.pos)).toEqual(before);
    for (const w of m.wrestlers) {
      const d = fromCentre(w);
      expect(Math.cos(w.heading)).toBeCloseTo(-w.pos.x / d);
      expect(Math.sin(w.heading)).toBeCloseTo(-w.pos.y / d);
    }
    m.update(3 * STEP);
    expect(m.phase).toBe("fight");
    expect(m.takeEvents().map((e) => e.type)).toEqual(["round", "fight"]);
  });

  it("starts a charge when Dash was held through it", () => {
    const m = new SumoMatch(["a", "b"], () => 0.5);
    dash(m, "a", true);
    m.update(SUMO.countdown + 2 * STEP);
    expect(get(m, "a").mode).toBe("charge");
  });

  it("forgets a tap made during it", () => {
    const m = new SumoMatch(["a", "b"], () => 0.5);
    dash(m, "a", true);
    dash(m, "a", false);
    m.update(SUMO.countdown + 0.1);
    expect(get(m, "a").mode).toBe("walk");
  });
});

/** A fight in which `dropped` rings have just gone, with everyone still in. */
function stage(ids: Array<string>, layout: LayoutId, dropped: number): SumoMatch {
  const m = fight(ids, layout);
  for (const drop of SUMO.platform.drops.slice(0, dropped)) {
    m.wrestlers.forEach((_, i) => place(m, ids[i], 2 * i, 0));
    m.time = drop;
    m.update(STEP);
  }
  expect(m.radius).toBeCloseTo(RINGS[dropped]);
  return m;
}

/** The deepest overlap of `w` with a drum or another wrestler, 0 if none. */
function overlap(m: SumoMatch, w: Wrestler): number {
  const others = m.wrestlers.filter((o) => o !== w && o.mode !== "out");
  const bodies = [...others.map((o) => ({ pos: o.pos, radius: radiusOf(o) })), ...m.drums];
  return Math.max(
    0,
    ...bodies.map((o) => radiusOf(w) + o.radius - Math.hypot(w.pos.x - o.pos.x, w.pos.y - o.pos.y)),
  );
}

interface Walked {
  past: number;
  deepest: number;
}

/**
 * Walks `a` with a constant stick for `time` s. Returns how far a single step ever took him past
 * the rim limit or, if he was already past it, past where he was; and his deepest overlap.
 */
function walkAlong(m: SumoMatch, angle: number, time: number): Walked {
  const a = get(m, "a");
  stick(m, "a", Math.cos(angle), Math.sin(angle));
  let past = 0;
  let deepest = 0;
  for (let t = 0; t < time; t += STEP) {
    const before = fromCentre(a);
    m.update(STEP);
    m.pickups = [];
    if (m.phase !== "fight" || a.mode === "out") {
      break;
    }
    past = Math.max(past, fromCentre(a) - Math.max(before, m.radius - SUMO.rim));
    deepest = Math.max(deepest, overlap(m, a));
  }
  return { past, deepest };
}

const around = (count: number) =>
  Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count);

describe("walking", () => {
  it("reaches walk speed toward the stick and faces that way", () => {
    const m = fight();
    const w = place(m, "a", 0, 0);
    place(m, "b", 0, -8);
    stick(m, "a", 0, 1);
    m.update(0.8);
    expect(w.vel.x).toBeCloseTo(0);
    expect(w.vel.y).toBeCloseTo(SUMO.walk.speed);
    expect(w.heading).toBeCloseTo(Math.PI / 2);
  });

  it("never takes a wrestler over the rim", () => {
    for (let angle = 0; angle < 2 * Math.PI; angle += 0.5) {
      const m = fight();
      const w = place(m, "a", 0, 4);
      place(m, "b", 0, 0);
      stick(m, "a", Math.cos(angle), Math.sin(angle));
      m.update(10);
      expect(w.mode).toBe("walk");
      expect(fromCentre(w)).toBeLessThan(m.radius);
    }
  });

  it.each(LAYOUTS)(
    "%s: drums never carry a walker over the rim, on any ring",
    (layout) => {
      for (let dropped = 0; dropped < RINGS.length; dropped++) {
        let walked = 0;
        const probe = stage(["a"], layout, dropped);
        const edge = probe.radius - SUMO.rim;
        const starts = [
          ...around(8).map((p) => ({ x: Math.cos(p) * edge, y: Math.sin(p) * edge })),
          // Touching each drum, on both sides of it as seen from the centre.
          ...probe.drums.flatMap((d) =>
            [-1, 1].map((side) => {
              const p = Math.atan2(d.pos.y, d.pos.x) + (side * Math.PI) / 2;
              const reach = d.radius + SUMO.radius;
              return { x: d.pos.x + Math.cos(p) * reach, y: d.pos.y + Math.sin(p) * reach };
            }),
          ),
        ];
        for (const start of starts) {
          for (const angle of around(12)) {
            const m = stage(["a"], layout, dropped);
            const a = place(m, "a", start.x, start.y);
            if (fromCentre(a) > edge + 1e-9 || overlap(m, a) > 1e-9) {
              continue;
            }
            const { past, deepest } = walkAlong(m, angle, 2);
            const where = `ring ${dropped}, from ${start.x} ${start.y}, stick ${angle}`;
            walked++;
            // Only the crumbling core may take the floor from under him.
            expect(a.mode === "walk" || m.radius < edge + 0.01, where).toBe(true);
            expect(past, where).toBeLessThan(1e-6);
            expect(deepest, where).toBeLessThan(0.02);
          }
        }
        expect(walked, `ring ${dropped}`).toBeGreaterThanOrEqual(90);
      }
    },
    30_000,
  );

  it("into an idle wrestler at the rim can push him off, but never the walker", () => {
    let pushedOff = 0;
    const edge = RINGS[0] - SUMO.rim;
    const starts = [
      // Beside him on the rim, and inside of him.
      ...[0.17, 0.2, 0.3].map((p) => ({ x: Math.cos(p) * edge, y: Math.sin(p) * edge })),
      { x: edge - 2, y: 0 },
      { x: edge - 2, y: 0.5 },
    ];
    for (const { x, y } of starts) {
      for (const angle of around(36)) {
        const m = fight(["a", "b", "c"], "triangle");
        place(m, "a", x, y);
        const b = place(m, "b", edge, 0);
        place(m, "c", -8, 0);
        const { past, deepest } = walkAlong(m, angle, 5);
        const where = `from ${x} ${y}, stick ${angle}`;
        expect(past, where).toBeLessThan(1e-6);
        expect(deepest, where).toBeLessThan(0.02);
        if (b.mode === "out") {
          pushedOff++;
          expect(m.stats.get("a")!.knockouts).toBe(1);
        }
      }
    }
    expect(pushedOff).toBeGreaterThan(0);
  }, 30_000);

  it("creeping while charging never does either", () => {
    const m = fight();
    const w = place(m, "a", 0, m.radius - 0.5, Math.PI / 2);
    stick(m, "a", 0, 1);
    dash(m, "a", true);
    m.update(SUMO.charge.dizzyAfter - 0.1);
    expect(w.mode).toBe("charge");
    expect(fromCentre(w)).toBeLessThan(m.radius);
  });
});

describe("dash", () => {
  it("launches at the slowest speed for a tap within one step", () => {
    const m = fight();
    const w = get(m, "a");
    dash(m, "a", true);
    dash(m, "a", false);
    expect(w.mode).toBe("roll");
    expect(speed(w)).toBeCloseTo(SUMO.launch.min);
    expect(m.takeEvents()).toEqual([{ type: "launch", id: "a", power: 0 }]);
  });

  it("launches at full speed after a full charge, toward the heading", () => {
    const m = fight();
    const w = place(m, "a", 0, 0, 1);
    launch(m, "a", SUMO.charge.full);
    expect(speed(w)).toBeCloseTo(SUMO.launch.max);
    expect(Math.atan2(w.vel.y, w.vel.x)).toBeCloseTo(1);
    expect(w.power).toBeCloseTo(1);
  });

  it("turns toward the stick while charging, at the charge turn rate", () => {
    const m = fight();
    const w = place(m, "a", 0, 0, 0);
    stick(m, "a", 0, 1);
    dash(m, "a", true);
    m.update(0.1);
    expect(w.heading).toBeCloseTo(SUMO.charge.turn * 0.1);
  });

  it("ignores the stick while rolling, then stands up for a moment", () => {
    const m = fight();
    const w = roll(m, "a", -8, 0, 0);
    place(m, "b", 0, 9);
    stick(m, "a", 0, 1);
    m.update(0.5);
    expect(w.mode).toBe("roll");
    expect(w.pos.y).toBeCloseTo(0);
    expect(w.vel.y).toBeCloseTo(0);
    run(m, 5, () => w.mode !== "roll");
    expect(w.mode).toBe("recover");
    expect(w.pos.x + 8).toBeGreaterThan(RINGS[0]);
    m.update(SUMO.recover - 0.05);
    expect(w.mode).toBe("recover");
    m.update(0.1);
    expect(w.mode).toBe("walk");
  });

  it("starts a charge after recovery when Dash was held through the roll", () => {
    const m = fight();
    const w = place(m, "a", 0, 0);
    launch(m, "a", 0);
    dash(m, "a", true);
    run(m, 5, () => w.mode === "charge");
    expect(w.mode).toBe("charge");
    expect(w.power).toBeLessThan(0.1);
  });

  it("makes him dizzy when held too long, for a while", () => {
    const m = fight();
    const w = get(m, "a");
    dash(m, "a", true);
    m.update(SUMO.charge.dizzyAfter - 0.05);
    expect(w.mode).toBe("charge");
    m.update(0.1);
    expect(w.mode).toBe("dizzy");
    expect(ofType(m.takeEvents(), "dizzy")).toEqual([{ type: "dizzy", id: "a" }]);
    dash(m, "a", false);
    expect(w.mode).toBe("dizzy");
    m.update(SUMO.dizzy);
    expect(w.mode).toBe("walk");
  });

  it("rolls over the rim and falls, touching nothing, with finite state", () => {
    const m = fight(["a", "b", "c"]);
    const w = roll(m, "a", 0, 9, Math.PI / 2);
    const events = run(m, 1);
    expect(w.mode).toBe("out");
    expect(w.height).toBeLessThan(0);
    expect(ofType(events, "out")).toMatchObject([{ id: "a", by: null, last: false }]);
    expect(m.stats.get("a")!.selfOuts).toBe(1);
    run(m, 10);
    const height = w.height;
    run(m, 0.1);
    expect(w.height).toBe(height);
    expectFinite(m);
  });
});

/** `b` at the centre is hit by `a` rolling in from the left; returns how far `b` moved. */
function pushed(m: SumoMatch, before: (b: Wrestler) => void = () => {}, power = 1): number {
  const b = place(m, "b", 0, 0);
  before(b);
  const a = roll(m, "a", -TOUCHING - 0.2, 0, 0);
  a.vel.x = SUMO.launch.min + (SUMO.launch.max - SUMO.launch.min) * power;
  run(m, 2);
  return b.pos.x;
}

/** Where `a`, `b` and `c` end up after a three-way pile-up. */
const endPositions = (ids: Array<string>) => {
  const m = fight(ids);
  place(m, "b", 0, 0.5);
  place(m, "c", 1.9, -0.6);
  roll(m, "a", -4, 0, 0);
  run(m, 1.5);
  return ["a", "b", "c"].map((id) => get(m, id).pos);
};

/** The hit reported for a roll at `power` times full speed. */
const hitAt = (power: number) => {
  const m = fight();
  place(m, "b", 0, 0);
  roll(m, "a", -TOUCHING - 0.2, 0, 0).vel.x *= power;
  return ofType(run(m, 0.2), "hit")[0];
};

describe("shoves", () => {
  it("push a walking wrestler 5 to 7 m at full charge and 1 to 2 m for a tap", () => {
    const full = pushed(fight());
    expect(full).toBeGreaterThan(5);
    expect(full).toBeLessThan(7);
    const tap = pushed(fight(), undefined, 0);
    expect(tap).toBeGreaterThan(1);
    expect(tap).toBeLessThan(2);
  });

  it("report the hit, stronger when faster", () => {
    expect(hitAt(1)).toMatchObject({ by: "a", to: "b", blocked: false });
    expect(hitAt(1).force).toBeGreaterThan(hitAt(0.5).force);
    expect(hitAt(1).force).toBeLessThanOrEqual(1);
  });

  it("carry a wrestler near the rim over it, crediting the attacker", () => {
    const m = fight(["a", "b", "c"]);
    const b = place(m, "b", 0, 10);
    place(m, "c", 0, -8);
    roll(m, "a", 0, 7.5, Math.PI / 2).vel.y = 12;
    const events = run(m, 2);
    expect(b.mode).toBe("out");
    expect(ofType(events, "out")[0]).toMatchObject({ id: "b", by: "a" });
    expect(m.stats.get("a")!.knockouts).toBe(1);
    expect(m.stats.get("b")!.selfOuts).toBe(0);
  });

  it("are the same whichever wrestler comes first in the match", () => {
    const first = endPositions(["a", "b", "c"]);
    endPositions(["c", "b", "a"]).forEach((p, i) => {
      expect(p.x).toBeCloseTo(first[i].x, 6);
      expect(p.y).toBeCloseTo(first[i].y, 6);
    });
  });

  it("push a dizzy wrestler further", () => {
    const dizzy = pushed(fight(), (b) => (b.mode = "dizzy"));
    expect(dizzy).toBeGreaterThan(1.2 * pushed(fight()));
  });

  it("credit the hardest of several at once, whoever comes first in the match", () => {
    for (const ids of [
      ["a", "b", "c"],
      ["c", "b", "a"],
    ]) {
      const m = fight(ids);
      const b = place(m, "b", 0, 0);
      place(m, "c", 0, TOUCHING - 0.01);
      roll(m, "a", -TOUCHING + 0.01, 0, 0);
      m.update(STEP);
      expect(b.touchedBy).toBe("a");
    }
  });

  it("do nothing between two walkers, who just stop each other", () => {
    const m = fight();
    const a = place(m, "a", -2, 0);
    const b = place(m, "b", 2, 0, Math.PI);
    stick(m, "a", 1, 0);
    stick(m, "b", -1, 0);
    expect(ofType(run(m, 2), "hit")).toEqual([]);
    expect(a.pos.x).toBeCloseTo(-SUMO.radius, 1);
    expect(b.pos.x).toBeCloseTo(SUMO.radius, 1);
    expect(b.touchedBy).toBe("a");
  });
});

/** Sets a wrestler charging toward `heading`. */
const charging = (heading: number) => (b: Wrestler) => {
  b.heading = heading;
  b.dash = true;
  b.mode = "charge";
  b.modeTime = 0;
};

/** Whether a charger facing `off` radians away from the attacker blocks the hit. */
const blocksHitFrom = (off: number) => {
  const m = fight();
  charging(Math.PI + off)(place(m, "b", 0, 0));
  roll(m, "a", -TOUCHING - 0.2, 0, 0);
  return ofType(run(m, 0.1), "hit")[0].blocked;
};

describe("front guard", () => {
  it("blocks a hit from the front and throws the attacker back", () => {
    const m = fight();
    const b = place(m, "b", 0, 0);
    charging(Math.PI)(b);
    const a = roll(m, "a", -TOUCHING - 0.2, 0, 0);
    const hits = ofType(run(m, 0.1), "hit");
    expect(hits).toMatchObject([{ by: "a", to: "b", blocked: true }]);
    expect(b.mode).toBe("charge");
    expect(a.mode).toBe("recover");
    expect(a.vel.x).toBeLessThan(-SUMO.walk.speed);
    expect(m.stats.get("b")!.blocked).toBe(1);
  });

  it("leaves nothing of the shove behind once he launches", () => {
    const m = fight();
    const b = place(m, "b", 0, 0);
    charging(Math.PI)(b);
    roll(m, "a", -TOUCHING - 0.2, 0, 0);
    run(m, 0.1);
    expect(b.knocked).toBeGreaterThan(0);
    dash(m, "b", false);
    expect(b.knocked).toBe(0);
  });

  it("ends at the guard angle", () => {
    expect(blocksHitFrom(SUMO.guard.angle - 0.05)).toBe(true);
    expect(blocksHitFrom(-SUMO.guard.angle + 0.05)).toBe(true);
    expect(blocksHitFrom(SUMO.guard.angle + 0.05)).toBe(false);
  });

  it("does not help from behind: at least 3 times further, and the charge breaks", () => {
    const front = pushed(fight(), charging(Math.PI));
    const m = fight();
    const back = pushed(m, charging(0));
    expect(back).toBeGreaterThan(3 * front);
    expect(front).toBeGreaterThan(0);

    const n = fight();
    const b = place(n, "b", 0, 0);
    charging(0)(b);
    roll(n, "a", -TOUCHING - 0.2, 0, 0);
    const events = run(n, 0.1);
    expect(ofType(events, "hit")[0].blocked).toBe(false);
    expect(b.mode).toBe("walk");
    expect(b.power).toBe(0);
  });
});

describe("drums", () => {
  it("send a roll back about as fast as it came, never above the cap", () => {
    const drum = drumsAt("cross", 0).find((d) => d.pos.x === 0 && d.pos.y === 0)!;
    for (const start of [10, SUMO.maxSpeed]) {
      const m = fight(["a", "b"], "cross");
      place(m, "b", 0, 9);
      const a = roll(m, "a", -4, 0, 0);
      a.vel.x = start;
      let before = 0;
      const events: Array<SumoEvent> = [];
      while (a.vel.x > 0) {
        before = a.vel.x;
        events.push(...run(m, STEP));
      }
      const back = Math.min(SUMO.maxSpeed, before * SUMO.drum.bounce);
      expect(-a.vel.x / before).toBeGreaterThan(0.95);
      expect(-a.vel.x / before).toBeLessThan(1.05);
      expect(Math.abs(-a.vel.x - back)).toBeLessThan(2 * SUMO.roll.drag * STEP);
      expect(-a.vel.x).toBeLessThanOrEqual(SUMO.maxSpeed);
      expect(ofType(events, "drum")).toHaveLength(1);
      expect(m.drums[ofType(events, "drum")[0].drum]).toEqual(drum);
      expect(m.stats.get("a")!.drums).toBe(1);
    }
  });

  it("stop a walker", () => {
    const m = fight(["a", "b"], "cross");
    const a = place(m, "a", -4, 0);
    place(m, "b", 0, 9);
    stick(m, "a", 1, 0);
    expect(ofType(run(m, 2), "drum")).toEqual([]);
    expect(a.pos.x).toBeCloseTo(-SUMO.radius - SUMO.drum.radius, 1);
  });
});

/** Drives every wrestler with random sticks and dashes for one frame. */
function scramble(m: SumoMatch, random: () => number): void {
  for (const w of m.wrestlers) {
    if (random() < 0.05) {
      stick(m, w.id, random() * 2 - 1, random() * 2 - 1);
    }
    if (random() < 0.04) {
      dash(m, w.id, !w.dash);
    }
  }
}

/** A minute of random play, updated in `slices` parts per frame. */
const play = (slices: number) => {
  const random = seeded(3);
  const m = new SumoMatch(["a", "b", "c", "d"], seeded(9));
  const events: Array<SumoEvent> = [];
  for (let i = 0; i < 60 * 60; i++) {
    scramble(m, random);
    for (let s = 0; s < slices; s++) {
      m.update(1 / 60 / slices);
    }
    events.push(...m.takeEvents());
  }
  return structuredClone({ wrestlers: m.wrestlers, events, result: m.result() });
};

describe("random play", () => {
  it.each(LAYOUTS)("%s: no bodies or drums overlap, no speed above the cap", (layout) => {
    for (let seed = 1; seed <= 5; seed++) {
      const random = seeded(seed);
      const m = new SumoMatch(["a", "b", "c", "d", "e", "f"], seeded(seed));
      m.layout = layout;
      m.update(SUMO.countdown);
      let deepest = 0;
      for (let t = 0; t < 20 && m.phase === "fight"; t += 1 / 60) {
        scramble(m, random);
        m.update(1 / 60);
        const alive = m.wrestlers.filter((w) => w.mode !== "out");
        alive.forEach((w, i) => {
          expect(speed(w)).toBeLessThanOrEqual(SUMO.maxSpeed + 1e-9);
          const others = [
            ...alive.slice(i + 1).map((o) => ({ pos: o.pos, radius: radiusOf(o) })),
            ...m.drums,
          ];
          for (const o of others) {
            const gap = Math.hypot(w.pos.x - o.pos.x, w.pos.y - o.pos.y) - radiusOf(w) - o.radius;
            deepest = Math.max(deepest, -gap);
          }
        });
      }
      expect(deepest).toBeLessThan(0.05);
      expectFinite(m);
    }
  });

  it("is identical for the same seed and inputs, however the time is sliced", () => {
    const once = play(1);
    expect(once.events.some((e) => e.type === "out")).toBe(true);
    expect(play(1)).toEqual(once);
    expect(play(2)).toEqual(once);
  });
});

/** `a` touches `b`, who falls `wait` s later. */
const fallAfter = (wait: number) => {
  const m = fight(["a", "b", "c"]);
  const b = place(m, "b", 0, 0);
  place(m, "a", -TOUCHING + 0.01, 0);
  place(m, "c", 0, -8);
  m.update(STEP);
  expect(b.touchedBy).toBe("a");
  place(m, "a", 0, 8);
  m.update(wait);
  b.pos = { x: 0, y: 50 };
  m.update(STEP);
  return m;
};

describe("credit", () => {
  it("goes to whoever touched him within the credit time", () => {
    const m = fallAfter(SUMO.credit - 0.1);
    expect(ofType(m.takeEvents(), "out")).toMatchObject([{ id: "b", by: "a" }]);
    expect(m.stats.get("a")!.knockouts).toBe(1);
  });

  it("goes to nobody later, and counts as falling without help", () => {
    const m = fallAfter(SUMO.credit + 0.1);
    expect(ofType(m.takeEvents(), "out")).toMatchObject([{ id: "b", by: null }]);
    expect(m.stats.get("a")!.knockouts).toBe(0);
    expect(m.stats.get("b")!.selfOuts).toBe(1);
  });
});

describe("platform", () => {
  it("cracks before each ring drops, by the warning time", () => {
    const m = fight(["a", "b"], "triangle");
    const at: Array<[string, number, number]> = [];
    const { drops, warning } = SUMO.platform;
    for (let t = 0; t < drops[2] + 1; t += STEP) {
      m.update(STEP);
      for (const e of m.takeEvents()) {
        if (e.type === "crack") {
          expect(m.cracking).toBe(e.ring);
          expect(m.radius).toBe(RINGS[e.ring]);
          at.push(["crack", e.ring, m.time]);
        } else if (e.type === "drop") {
          expect(m.cracking).toBeNull();
          expect(m.radius).toBeCloseTo(RINGS[e.ring + 1]);
          at.push(["drop", e.ring, m.time]);
        }
      }
      // Kept in the middle and apart, so the round goes on.
      place(m, "a", -1, 0);
      place(m, "b", 1, 0);
    }
    expect(at.map(([type, ring]) => [type, ring])).toEqual(
      [0, 1, 2].flatMap((ring) => [
        ["crack", ring],
        ["drop", ring],
      ]),
    );
    drops.forEach((drop, i) => {
      expect(at[2 * i + 1][2]).toBeCloseTo(drop, 1);
      expect(at[2 * i + 1][2] - at[2 * i][2]).toBeCloseTo(warning, 1);
    });
  });

  it("takes drums, pickups, ice and idle wrestlers down with a ring", () => {
    const m = fight(["a", "b", "c"], "scatter");
    place(m, "a", -1, 0);
    place(m, "b", 1, 0);
    const c = place(m, "c", 0, 10.5);
    const outer = drumsAt("scatter", 0).filter((d) => d.ring === 0).length;
    expect(outer).toBeGreaterThan(0);
    const all = m.drums.length;
    m.update(SUMO.platform.drops[0] - 0.1);
    m.pickups = [
      { id: 90, kind: "ice", pos: { x: 0, y: -10 } },
      { id: 91, kind: "ice", pos: { x: 0, y: -8 } },
    ];
    m.ice = [
      { pos: { x: 0, y: -10 }, radius: 1, left: 9 },
      { pos: { x: 0, y: -8 }, radius: 1, left: 9 },
    ];
    expect(c.mode).toBe("walk");
    m.update(0.2);
    expect(m.radius).toBe(RINGS[1]);
    expect(m.drums).toHaveLength(all - outer);
    expect(m.pickups.map((p) => p.id)).toEqual([91]);
    expect(m.ice).toHaveLength(1);
    expect(c.mode).toBe("out");
  });

  it.each(LAYOUTS)("%s: ends every round within a minute, even with no input", (layout) => {
    for (const ids of [["a"], ["a", "b"], ["a", "b", "c", "d", "e", "f"]]) {
      const m = fight(ids, layout);
      run(m, 60, () => m.phase !== "fight");
      expect(m.phase).toBe("roundEnd");
      expect(m.time).toBeLessThan(60);
    }
  });
});

describe("rounds", () => {
  it("go to the last wrestler standing, who then cannot fall", () => {
    const m = fight();
    const a = roll(m, "a", 0, 9, Math.PI / 2);
    knockOutAllBut(m, "a");
    const events = m.takeEvents();
    expect(ofType(events, "out")).toMatchObject([{ id: "b", last: true }]);
    expect(ofType(events, "win")).toEqual([{ type: "win", id: "a" }]);
    expect(m.wins.get("a")).toBe(1);
    expect(m.phase).toBe("roundEnd");
    m.update(SUMO.roundEnd - 0.1);
    expect(a.mode).not.toBe("out");
    expect(fromCentre(a)).toBeLessThan(m.radius);
  });

  it("start again with everything reset, seats turned and another layout", () => {
    const m = fight(["a", "b", "c"]);
    const seat = { ...new SumoMatch(["a", "b", "c"]).wrestlers[1].pos };
    const first = m.layout;
    Object.assign(get(m, "a"), { giant: 3, spikes: 2, touchedBy: "b", touchedLeft: 2 });
    m.ice.push({ pos: { x: 0, y: 0 }, radius: 1, left: 60 });
    m.pickups.push({ id: 90, kind: "ice", pos: { x: 0, y: 0 } });
    knockOutAllBut(m, "a");
    m.takeEvents();
    m.update(SUMO.roundEnd);
    expect(m).toMatchObject({ phase: "countdown", round: 2, time: 0, radius: RINGS[0] });
    expect(m.layout).not.toBe(first);
    expect(m.takeEvents()).toEqual([{ type: "round", round: 2, layout: m.layout }]);
    expect(m.ice).toEqual([]);
    expect(m.pickups).toEqual([]);
    expect(m.wrestlers.every((w) => w.mode === "walk" && w.height === 0)).toBe(true);
    const a = get(m, "a");
    expect(a).toMatchObject({ giant: 0, spikes: 0, knocked: 0, touchedBy: null });
    expect(a.pos).toEqual(seat);
  });

  it("score nobody when the last ones fall together", () => {
    const m = fight();
    knockOutAllBut(m, null);
    const events = m.takeEvents();
    expect(ofType(events, "win")).toEqual([{ type: "win", id: null }]);
    expect(ofType(events, "out").map((e) => e.last)).toEqual([true, true]);
    expect([...m.wins.values()]).toEqual([0, 0]);
    m.update(SUMO.roundEnd);
    expect(m).toMatchObject({ phase: "countdown", round: 2 });
  });

  it("end the match at the winning number of wins", () => {
    const m = fight();
    for (let i = 1; i <= SUMO.wins; i++) {
      run(m, 10, () => m.phase === "fight");
      expect(m.round).toBe(i);
      knockOutAllBut(m, "b");
    }
    expect(ofType(run(m, SUMO.roundEnd + 0.1), "end")).toHaveLength(1);
    expect(m.phase).toBe("over");
    m.update(5);
    expect(m.phase).toBe("over");
    expect(m.takeEvents()).toEqual([]);
    expect(m.result().scores[0]).toEqual({ playerId: "b", score: SUMO.wins });
  });

  it("rank by wins, then by knockouts", () => {
    const m = new SumoMatch(["a", "b", "c", "d"]);
    m.wins.set("d", 2).set("b", 1).set("c", 1);
    m.stats.get("a")!.knockouts = 9;
    m.stats.get("c")!.knockouts = 2;
    m.stats.get("b")!.knockouts = 1;
    expect(m.result().scores).toEqual([
      { playerId: "d", score: 2 },
      { playerId: "c", score: 1 },
      { playerId: "b", score: 1 },
      { playerId: "a", score: 0 },
    ]);
  });
});

/** `a` at the centre takes a pickup of this kind. */
const take = (m: SumoMatch, kind: PickupKind) => {
  const a = place(m, "a", 0, 0);
  m.pickups = [{ id: 90, kind, pos: { x: 0.2, y: 0 } }];
  m.update(STEP);
  return a;
};

/** How far "b" at the centre ends up after "a" has walked at him from the left for 1.5 s. */
function walkInto(spiked: "a" | "b" | null, push: number, ids = ["a", "b"]) {
  const m = fight(ids);
  const a = place(m, "a", -TOUCHING, 0);
  const b = place(m, "b", 0, 0, Math.PI);
  if (spiked) {
    get(m, spiked).spikes = SUMO.spikes.time;
  }
  stick(m, "a", 1, 0);
  stick(m, "b", push, 0);
  m.update(1.5);
  return { a, b };
}

/** Speed of a sliding wrestler just after someone with `spikes` s left walked into him. */
function slideAfter(spikes: number): number {
  const m = fight();
  const a = place(m, "a", -TOUCHING + 0.01, 0);
  Object.assign(a, { spikes, vel: { x: SUMO.walk.speed, y: 0 } });
  stick(m, "a", 1, 0);
  const b = place(m, "b", 0, 0);
  b.knocked = 1;
  m.update(STEP);
  return speed(b);
}

describe("pickups", () => {
  it("appear on time, never more than allowed, on safe floor clear of drums", () => {
    const m = new SumoMatch(["a", "b"], seeded(5));
    m.layout = "cross";
    m.update(SUMO.countdown);
    let count = 0;
    const events = run(m, SUMO.platform.drops[1], () => {
      place(m, "a", 8.5, 0);
      place(m, "b", -8.5, 0);
      count = Math.max(count, m.pickups.length);
      return false;
    });
    const spawns = ofType(events, "spawn");
    expect(spawns.length).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(SUMO.pickup.max);
    for (const { pickup } of spawns) {
      expect(Math.hypot(pickup.pos.x, pickup.pos.y)).toBeLessThan(m.radius);
      for (const d of drumsAt("cross", 0)) {
        const distance = Math.hypot(pickup.pos.x - d.pos.x, pickup.pos.y - d.pos.y);
        expect(distance).toBeGreaterThan(d.radius + SUMO.pickup.radius);
      }
    }
  });

  it("never appear on a ring that is about to drop", () => {
    // The outermost spot the random numbers can give, while the outer ring cracks.
    const m = new SumoMatch(["a", "b"], () => 0.999);
    m.layout = "gate";
    m.update(SUMO.countdown);
    place(m, "a", 0, -3);
    place(m, "b", 0, 3);
    m.time = SUMO.platform.drops[0] - 1;
    m.update(2 * STEP);
    expect(m.cracking).toBe(0);
    const [spawn] = ofType(m.takeEvents(), "spawn");
    expect(Math.hypot(spawn.pickup.pos.x, spawn.pickup.pos.y)).toBeLessThan(RINGS[1]);
  });

  it("go to the nearest of two who touch them", () => {
    for (const ids of [
      ["a", "b"],
      ["b", "a"],
    ]) {
      const m = fight(ids);
      place(m, "a", -1, 0);
      place(m, "b", 1.2, 0);
      m.pickups = [{ id: 90, kind: "giant", pos: { x: 0, y: 0 } }];
      m.update(STEP);
      expect(m.stats.get("a")!.pickups).toBe(1);
      expect(m.stats.get("b")!.pickups).toBe(0);
    }
  });

  it("are used on touch, reported and counted", () => {
    const m = fight();
    take(m, "giant");
    expect(m.pickups).toEqual([]);
    expect(ofType(m.takeEvents(), "pickup")).toMatchObject([{ id: "a", kind: "giant" }]);
    expect(m.stats.get("a")!.pickups).toBe(1);
  });

  it("giant: bigger, slower to turn and harder to shove, for a while", () => {
    const m = fight();
    const a = take(m, "giant");
    expect(radiusOf(a)).toBeCloseTo(SUMO.radius * SUMO.giant.scale);
    a.heading = 0;
    stick(m, "a", 0, 1);
    m.update(0.05);
    expect(a.heading).toBeLessThan(SUMO.walk.turn * 0.05 - 0.01);
    m.update(SUMO.giant.time);
    expect(radiusOf(a)).toBe(SUMO.radius);

    const giant = pushed(fight(), (b) => (b.giant = SUMO.giant.time));
    expect(giant).toBeLessThan(0.7 * pushed(fight()));
  });

  it("giant: makes room for himself at once, also beside a drum", () => {
    const m = fight(["a", "b"], "cross");
    const b = place(m, "b", TOUCHING / 2 + SUMO.drum.radius, 0); // against the middle drum
    const a = place(m, "a", b.pos.x + TOUCHING, 0);
    m.pickups = [{ id: 90, kind: "giant", pos: { ...a.pos } }];
    m.update(STEP);
    expect(a.giant).toBeGreaterThan(0);
    expect(overlap(m, a)).toBeLessThan(0.02);
    expect(overlap(m, b)).toBeLessThan(0.02);
  });

  it("shockwave: blasts everyone near away, less when further, and nobody beyond", () => {
    const m = fight(["a", "b", "c", "d"]);
    const b = place(m, "b", 2.2, 0);
    const c = place(m, "c", -(SUMO.shockwave.radius - 0.5), 0);
    const d = place(m, "d", 0, SUMO.shockwave.radius + 0.5);
    const a = take(m, "shockwave");
    expect(b.vel.x).toBeGreaterThan(SUMO.walk.speed);
    expect(c.vel.x).toBeLessThan(0);
    expect(-c.vel.x).toBeLessThan(b.vel.x);
    expect(speed(a) + speed(d)).toBe(0);
    expect(b.touchedBy).toBe("a");
    expect(ofType(m.takeEvents(), "hit").map((e) => [e.by, e.to])).toEqual([
      ["a", "b"],
      ["a", "c"],
    ]);
  });

  it("spikes: cannot be shoved, throw the attacker back, and prevent dash until gone", () => {
    const m = fight();
    const b = place(m, "b", 0, 0);
    b.spikes = SUMO.spikes.time;
    const a = roll(m, "a", -TOUCHING - 0.2, 0, 0);
    dash(m, "b", true);
    const hits = ofType(run(m, 0.2), "hit");
    expect(hits).toMatchObject([{ by: "a", to: "b", blocked: true }]);
    expect(a.vel.x).toBeLessThan(0);
    expect(Math.abs(b.pos.x)).toBeLessThan(0.05);
    expect(b.mode).toBe("walk");
    m.update(SUMO.spikes.time);
    expect(b.mode).toBe("charge");
  });

  it("spikes: walking into someone pushes no harder than without them", () => {
    const idle = walkInto(null, 0).b.pos.x;
    expect(idle).toBeGreaterThan(0.2);
    expect(walkInto("a", 0).b.pos.x).toBeLessThanOrEqual(idle + 0.01);
    expect(walkInto("a", 0).b.pos.x).toBeGreaterThan(0.8 * idle);
    // Whoever pushes back holds him, whichever comes first in the list.
    expect(Math.abs(walkInto("a", -1).b.pos.x)).toBeLessThan(0.05);
    expect(Math.abs(walkInto("a", -1, ["b", "a"]).b.pos.x)).toBeLessThan(0.05);
  });

  it("spikes: walking into someone who slides does not throw him", () => {
    expect(slideAfter(SUMO.spikes.time)).toBeCloseTo(slideAfter(0));
  });

  it("spikes: hold against walkers, and against a ram while walking", () => {
    for (const giant of [0, 5]) {
      const m = fight();
      const a = place(m, "a", 0, 0);
      a.spikes = SUMO.spikes.time;
      place(m, "b", 2.5, 0).giant = giant;
      stick(m, "b", -1, 0);
      m.update(1.5);
      expect(Math.abs(a.pos.x)).toBeLessThan(0.05);
    }

    const m = fight();
    const a = place(m, "a", 0, 0);
    a.spikes = SUMO.spikes.time;
    stick(m, "a", 1, 0);
    m.update(0.2);
    const b = roll(m, "b", a.pos.x + TOUCHING + 0.1, 0, Math.PI);
    const hits = ofType(run(m, 0.1), "hit");
    expect(hits).toMatchObject([{ by: "b", to: "a", blocked: true }]);
    expect(b.vel.x).toBeGreaterThan(SUMO.walk.speed);
    expect(a.vel.x).toBeGreaterThan(0.9 * SUMO.walk.speed);
  });

  it("spikes: end a charge or a roll", () => {
    for (const held of [true, false]) {
      const m = fight();
      place(m, "a", 0, 0);
      dash(m, "a", true);
      dash(m, "a", held);
      const a = get(m, "a");
      m.pickups = [{ id: 90, kind: "spikes", pos: { x: 0.2, y: 0 } }];
      m.update(STEP);
      expect(a.mode).toBe("walk");
      expect(speed(a)).toBeLessThanOrEqual(SUMO.walk.speed);
      expect(a.spikes).toBeCloseTo(SUMO.spikes.time);
    }
  });

  it("ice: leaves a slippery patch that melts", () => {
    const slide = (ice: boolean) => {
      const m = fight();
      const a = ice ? take(m, "ice") : place(m, "a", 0, 0);
      expect(m.ice).toHaveLength(ice ? 1 : 0);
      a.vel = { x: SUMO.walk.speed, y: 0 };
      run(m, 1);
      return a.pos.x;
    };
    expect(slide(true)).toBeGreaterThan(3 * slide(false));

    const m = fight();
    take(m, "ice");
    m.update(SUMO.ice.time + 0.1);
    expect(m.ice).toEqual([]);
  });

  it("ice: a shove across it goes further", () => {
    const m = fight();
    m.ice = [{ pos: { x: 1, y: 0 }, radius: SUMO.ice.radius, left: SUMO.ice.time }];
    expect(pushed(m)).toBeGreaterThan(pushed(fight()) + 0.5);
  });
});

describe("input", () => {
  it("ignores anything malformed and unknown ids", () => {
    const m = fight();
    stick(m, "a", 0.5, 0);
    const bad: Array<unknown> = [
      null,
      undefined,
      7,
      "dash",
      [],
      {},
      { stick: null },
      { stick: {} },
      { stick: { x: 1 } },
      { stick: { x: "1", y: 0 } },
      { stick: { x: Number.NaN, y: 0 } },
      { stick: { x: 0, y: Infinity } },
      { button: "dash" },
      { button: "dash", down: 1 },
      { button: "jump", down: true },
    ];
    for (const data of bad) {
      m.input("a", data);
      m.input("nobody", data);
    }
    stick(m, "nobody", 1, 0);
    expect(get(m, "a")).toMatchObject({ stick: { x: 0.5, y: 0 }, dash: false, mode: "walk" });
    m.update(0.5);
    expectFinite(m);
  });

  it("clamps the stick to length 1", () => {
    const m = fight();
    stick(m, "a", 30, 40);
    expect(get(m, "a").stick.x).toBeCloseTo(0.6);
    expect(get(m, "a").stick.y).toBeCloseTo(0.8);
    stick(m, "a", 1e308, 1e308);
    m.update(0.1);
    expectFinite(m);
  });
});
