import { describe, expect, it } from "vite-plus/test";
import { LAYOUTS, mushroomsAt } from "./arena.ts";
import type { LayoutId } from "./arena.ts";
import { SumoMatch } from "./match.ts";
import type { SumoEvent } from "./match.ts";
import { SUMO, radiusOf, setMode } from "./sumo.ts";
import { knockback } from "./meter.ts";
import { startPose } from "./arena.ts";
import { LID } from "./lid.ts";
import { TIN, ANCHOVY } from "./tins.ts";
import { RADIUS, onFloor, sliceGap } from "./floor.ts";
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
const dash = (m: SumoMatch, id: string, down: boolean) => m.input(id, { button: "a", down });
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
  setMode(w, "roll");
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
    expect(m.takeEvents().map((e) => e.type)).toEqual(["fight"]);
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

/** A fight on a platform that is whole, or has lost its slice. */
function stage(ids: Array<string>, layout: LayoutId, sliced: boolean): SumoMatch {
  const m = fight(ids, layout);
  if (sliced) {
    m.wrestlers.forEach((_, i) => place(m, ids[i], -2 - 3 * i, 0));
    m.time = SUMO.platform.dropAt;
    m.update(STEP);
  }
  expect(m.sliced).toBe(sliced);
  return m;
}

/** The deepest overlap of `w` with a mushroom or another wrestler, 0 if none. */
function overlap(m: SumoMatch, w: Wrestler): number {
  const others = m.wrestlers.filter((o) => o !== w && o.mode !== "out");
  const bodies = [...others.map((o) => ({ pos: o.pos, radius: radiusOf(o) })), ...m.mushrooms];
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
    if (m.phase !== "fight" || a.mode === "out") {
      break;
    }
    past = Math.max(past, fromCentre(a) - Math.max(before, RADIUS - SUMO.rim));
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
      expect(fromCentre(w)).toBeLessThan(RADIUS);
    }
  });

  it.each(LAYOUTS)(
    "%s: mushrooms never carry a walker over the rim or the cut",
    (layout) => {
      for (const sliced of [false, true]) {
        let walked = 0;
        const probe = stage(["a"], layout, sliced);
        const edge = RADIUS - SUMO.rim;
        const starts = [
          ...around(8).map((p) => ({ x: Math.cos(p) * edge, y: Math.sin(p) * edge })),
          // Touching each mushroom, on both sides of it as seen from the centre.
          ...probe.mushrooms.flatMap((d) =>
            [-1, 1].map((side) => {
              const p = Math.atan2(d.pos.y, d.pos.x) + (side * Math.PI) / 2;
              const reach = d.radius + SUMO.radius;
              return { x: d.pos.x + Math.cos(p) * reach, y: d.pos.y + Math.sin(p) * reach };
            }),
          ),
        ];
        for (const start of starts) {
          for (const angle of around(12)) {
            const m = stage(["a"], layout, sliced);
            const a = place(m, "a", start.x, start.y);
            const off = sliced && sliceGap(a.pos) < SUMO.rim;
            if (off || fromCentre(a) > edge + 1e-9 || overlap(m, a) > 1e-9) {
              continue;
            }
            const { past, deepest } = walkAlong(m, angle, 2);
            const where = `sliced ${sliced}, from ${start.x} ${start.y}, stick ${angle}`;
            walked++;
            expect(deepest, where).toBeLessThan(0.02);
            expect(a.mode, where).toBe("walk");
            expect(past, where).toBeLessThan(1e-6);
          }
        }
        expect(walked, `sliced ${sliced}`).toBeGreaterThanOrEqual(60);
      }
    },
    30_000,
  );

  it("into an idle wrestler at the rim can push him off, but never the walker", () => {
    let pushedOff = 0;
    const edge = RADIUS - SUMO.rim;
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
        place(m, "b", edge, 0);
        place(m, "c", -8, 0);
        const { past, deepest } = walkAlong(m, angle, 5);
        const where = `from ${x} ${y}, stick ${angle}`;
        expect(past, where).toBeLessThan(1e-6);
        expect(deepest, where).toBeLessThan(0.02);
        // He is back again by now, so the point tells.
        if (m.points.get("a")! > 0) {
          pushedOff++;
        }
      }
    }
    expect(pushedOff).toBeGreaterThan(0);
  }, 30_000);

  it("creeping while charging never does either", () => {
    const m = fight();
    const w = place(m, "a", 0, RADIUS - 0.5, Math.PI / 2);
    stick(m, "a", 0, 1);
    dash(m, "a", true);
    m.update(SUMO.charge.dizzyAfter - 0.1);
    expect(w.mode).toBe("charge");
    expect(fromCentre(w)).toBeLessThan(RADIUS);
  });
});

describe("dash", () => {
  it("launches slowly for a hold just longer than a tap", () => {
    const m = fight();
    const w = get(m, "a");
    launch(m, "a", SUMO.slap.tap + STEP);
    expect(w.mode).toBe("roll");
    expect(speed(w)).toBeLessThan((SUMO.launch.min + SUMO.launch.max) / 2);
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
    expect(w.pos.x + 8).toBeGreaterThan(14);
    m.update(SUMO.recover - 0.05);
    expect(w.mode).toBe("recover");
    m.update(0.1);
    expect(w.mode).toBe("walk");
  });

  it("aims itself at whoever stands nearly in front, but not at someone aside", () => {
    const angle = SUMO.assist.angle + Math.atan2(TOUCHING, 6);
    for (const [off, bends] of [
      [angle - 0.1, true],
      [angle + 0.1, false],
    ] as const) {
      const m = fight();
      place(m, "b", 6 * Math.cos(off), 6 * Math.sin(off));
      const a = place(m, "a", 0, 0);
      launch(m, "a", SUMO.slap.tap + STEP);
      expect(a.heading).toBeCloseTo(bends ? off : 0);
    }
  });

  it("brakes at the edge: a middling roll stops there, a full one goes over", () => {
    for (const [held, mode] of [
      [SUMO.charge.full / 2, "walk"],
      [SUMO.charge.full, "out"],
    ] as const) {
      const m = fight();
      place(m, "b", 0, -10);
      const a = place(m, "a", 10, 0);
      launch(m, "a", held);
      run(m, 2);
      expect(a.mode, `held ${held}`).toBe(mode);
    }
  });

  it("counts a press he was too busy for as soon as he is free, unless that takes long", () => {
    for (const [held, busy, mode] of [
      [0.05, SUMO.patience - 0.1, "slap"],
      [SUMO.slap.tap + 0.05, SUMO.patience - 0.1, "roll"],
      [0.05, SUMO.patience + 0.1, "walk"],
    ] as const) {
      const m = fight();
      const a = place(m, "a", 0, 0);
      a.knocked = held + busy;
      launch(m, "a", held);
      expect(a.mode).toBe("walk");
      run(m, busy + 0.05);
      expect(a.mode, `held ${held}, busy ${busy}`).toBe(mode);
    }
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

  it("makes him stunned when held too long, for a while", () => {
    const m = fight();
    const w = get(m, "a");
    dash(m, "a", true);
    m.update(SUMO.charge.dizzyAfter - 0.05);
    expect(w.mode).toBe("charge");
    m.update(0.1);
    expect(w.mode).toBe("stunned");
    expect(ofType(m.takeEvents(), "stun")).toEqual([{ type: "stun", id: "a", cause: "charge" }]);
    dash(m, "a", false);
    expect(w.mode).toBe("stunned");
    // Shorter than what another can do to him.
    expect(SUMO.charge.dizzy).toBeLessThan(SUMO.stun.time);
    m.update(SUMO.charge.dizzy);
    expect(w.mode).toBe("walk");
  });

  it("rolls over the rim and falls, touching nothing, with finite state", () => {
    const m = fight(["a", "b", "c"]);
    const w = roll(m, "a", 0, 12, Math.PI / 2);
    const events = run(m, 1);
    expect(w.mode).toBe("out");
    expect(w.height).toBeLessThan(0);
    expect(ofType(events, "out")).toMatchObject([{ id: "a", by: null }]);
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
  it("push an unbattered walker 3.5 to 5 m at full charge and about 1 m for a tap", () => {
    const full = pushed(fight());
    expect(full).toBeGreaterThan(3.5);
    expect(full).toBeLessThan(5);
    const tap = pushed(fight(), undefined, 0);
    expect(tap).toBeGreaterThan(0.6);
    expect(tap).toBeLessThan(1.5);
  });

  it("report the hit, stronger when faster", () => {
    expect(hitAt(1)).toMatchObject({ by: "a", to: "b", blocked: false });
    expect(hitAt(1).force).toBeGreaterThan(hitAt(0.5).force);
    expect(hitAt(1).force).toBeLessThanOrEqual(1);
  });

  it("carry a wrestler near the rim over it, crediting the attacker", () => {
    const m = fight(["a", "b", "c"]);
    const b = place(m, "b", 0, 13);
    b.meter = 0.5;
    place(m, "c", 0, -8);
    roll(m, "a", 0, 10.5, Math.PI / 2).vel.y = 12;
    const events = run(m, 2);
    expect(b.mode).toBe("out");
    expect(ofType(events, "out")[0]).toMatchObject({ id: "b", by: "a" });
    expect(m.points.get("a")).toBe(1);
  });

  it("are the same whichever wrestler comes first in the match", () => {
    const first = endPositions(["a", "b", "c"]);
    endPositions(["c", "b", "a"]).forEach((p, i) => {
      expect(p.x).toBeCloseTo(first[i].x, 6);
      expect(p.y).toBeCloseTo(first[i].y, 6);
    });
  });

  it("push a stunned wrestler further", () => {
    const stunned = pushed(fight(), (b) => (b.mode = "stunned"));
    expect(stunned).toBeGreaterThan(1.2 * pushed(fight()));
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
    expect(a.mode).toBe("stunned");
    expect(a.vel.x).toBeLessThan(-SUMO.walk.speed);
  });

  it("leaves nothing of the shove behind once he launches", () => {
    const m = fight();
    const b = place(m, "b", 0, 0);
    charging(Math.PI)(b);
    roll(m, "a", -TOUCHING - 0.2, 0, 0);
    run(m, 0.1);
    b.knocked = 0.2;
    b.dashTime = SUMO.slap.tap;
    dash(m, "b", false);
    expect(b.mode).toBe("roll");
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

describe("mushrooms", () => {
  it("send a roll back faster than it came, never above the cap", () => {
    const mushroom = mushroomsAt("cross", 0).find((d) => d.pos.x === 0 && d.pos.y === 0)!;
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
      const back = Math.min(SUMO.maxSpeed, before * SUMO.mushroom.bounce);
      expect(Math.abs(-a.vel.x - back)).toBeLessThan(
        2 * SUMO.roll.drag * STEP * SUMO.mushroom.bounce,
      );
      expect(-a.vel.x).toBeLessThanOrEqual(SUMO.maxSpeed);
      expect(ofType(events, "mushroom")).toHaveLength(1);
      expect(m.mushrooms[ofType(events, "mushroom")[0].mushroom]).toEqual(mushroom);
    }
  });

  it("throw a walker back, out of their control for a moment, filling no meter", () => {
    const m = fight(["a", "b"], "cross");
    const a = place(m, "a", -SUMO.radius - SUMO.mushroom.radius - 0.05, 0);
    place(m, "b", 0, 9);
    stick(m, "a", 1, 0);
    run(m, 1, () => a.vel.x < 0);
    expect(a.vel.x).toBeCloseTo(-SUMO.mushroom.kick, 0);
    expect(a.knocked).toBeGreaterThan(0);
    expect(a.meter).toBe(0);
    expect(ofType(m.takeEvents(), "mushroom").length).toBeLessThanOrEqual(1);
  });

  it("leave one who lets go standing still", () => {
    const m = fight(["a", "b"], "cross");
    const a = place(m, "a", -SUMO.radius - SUMO.mushroom.radius + 0.1, 0);
    place(m, "b", 0, 9);
    run(m, 2);
    expect(speed(a)).toBeCloseTo(0);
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
  it.each(LAYOUTS)("%s: no bodies or mushrooms overlap, no speed above the cap", (layout) => {
    for (let seed = 1; seed <= 5; seed++) {
      const random = seeded(seed);
      const m = new SumoMatch(["a", "b", "c", "d", "e", "f"], seeded(seed));
      m.layout = layout;
      m.update(SUMO.countdown);
      let deepest = 0;
      for (let t = 0; t < 20 && m.phase === "fight"; t += 1 / 60) {
        scramble(m, random);
        m.update(1 / 60);
        // Whoever is held or thrown is off the ground, over the others.
        const alive = m.wrestlers.filter((w) => !["out", "held", "thrown"].includes(w.mode));
        alive.forEach((w, i) => {
          expect(speed(w)).toBeLessThanOrEqual(SUMO.maxSpeed + 1e-9);
          const others = [
            ...alive.slice(i + 1).map((o) => ({ pos: o.pos, radius: radiusOf(o) })),
            ...m.mushrooms,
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
    expect(m.points.get("a")).toBe(1);
  });

  it("goes to nobody later", () => {
    const m = fallAfter(SUMO.credit + 0.1);
    expect(ofType(m.takeEvents(), "out")).toMatchObject([{ id: "b", by: null }]);
    expect(m.points.get("a")).toBe(0);
  });
});

const END = SUMO.match.time;

/** Stands everyone apart near the middle and steps the match to just past `time`. */
function skipTo(m: SumoMatch, time: number): void {
  m.wrestlers.forEach((w, i) => place(m, w.id, 3 * i - 3, -2));
  m.time = time - 0.1;
  m.update(0.1);
}

/** Drops `id` off the platform, last touched by `by`. */
function fell(m: SumoMatch, id: string, by: string | null): Array<SumoEvent> {
  const touched = { touchedBy: by, touchedLeft: by ? SUMO.credit : 0, pos: { x: 50, y: 0 } };
  Object.assign(get(m, id), touched);
  m.update(STEP);
  return m.takeEvents();
}

describe("the match", () => {
  it("scores a point for the last toucher and brings the faller back", () => {
    const m = fight();
    expect(ofType(fell(m, "b", "a"), "out")).toMatchObject([{ id: "b", by: "a" }]);
    expect(m.points.get("a")).toBe(1);
    const b = get(m, "b");
    run(m, SUMO.match.respawn - 0.1);
    expect(b.mode).toBe("out");
    expect(ofType(run(m, 0.2), "back")).toEqual([{ type: "back", id: "b" }]);
    expect(b.mode).toBe("walk");
    expect(fromCentre(b)).toBeLessThan(RADIUS - SUMO.rim);
    expect(b.height).toBe(0);
    expect(b.touchedBy).toBeNull();
  });

  it("gives nobody a point for falling alone", () => {
    const m = fight();
    fell(m, "b", null);
    expect([...m.points.values()]).toEqual([0, 0]);
    expect(m.phase).toBe("fight");
  });

  it("takes the slice once, in the last minute, after a warning", () => {
    const { dropAt, warning } = SUMO.platform;
    const m = fight(["a", "b"], "triangle");
    skipTo(m, dropAt - warning - 0.5);
    expect([m.sliced, m.cracking]).toEqual([false, false]);
    skipTo(m, dropAt - warning + 0.2);
    expect([m.sliced, m.cracking]).toEqual([false, true]);
    skipTo(m, dropAt + 0.2);
    expect([m.sliced, m.cracking]).toEqual([true, false]);
    skipTo(m, END - 1);
    expect(m.sliced).toBe(true);
  });

  it("takes the mushrooms and idle wrestlers on the slice down with it, and no others", () => {
    const m = fight(["a", "b", "c"], "scatter");
    const stay = mushroomsAt("scatter", 0).filter((d) => onFloor(d.pos, true, d.radius));
    expect(stay.length).toBeLessThan(mushroomsAt("scatter", 0).length);
    skipTo(m, SUMO.platform.dropAt - 1);
    const b = place(m, "b", -12, 0);
    const c = place(m, "c", 13, 0);
    run(m, 1.2);
    expect(m.mushrooms).toEqual(stay);
    expect([b.mode, c.mode]).toEqual(["walk", "out"]);
  });

  it("never takes a walker over the cut", () => {
    for (const angle of around(16)) {
      const m = stage(["a", "b"], "gate", true);
      const a = place(m, "a", 1, 4);
      place(m, "b", -10, 0);
      stick(m, "a", Math.cos(angle), Math.sin(angle));
      m.update(8);
      expect(a.mode, `stick ${angle}`).toBe("walk");
      expect(sliceGap(a.pos), `stick ${angle}`).toBeGreaterThan(SUMO.rim - 0.05);
    }
  });

  it("drops whoever rolls over the gap", () => {
    const m = stage(["a", "b"], "gate", true);
    place(m, "b", 0, -10);
    const a = roll(m, "a", -6, 0, 0);
    run(m, 1);
    expect(a.mode).toBe("out");
  });

  it("brings the fallen back clear of the gap", () => {
    const m = stage(["a", "b", "c"], "gate", true);
    for (let i = 0; i < 4; i++) {
      fell(m, "b", null);
      run(m, SUMO.match.respawn + 0.1);
      expect(sliceGap(get(m, "b").pos)).toBeGreaterThan(SUMO.radius - 0.1);
    }
  });

  it("stops the carousel when the slice goes", () => {
    const m = stage(["a"], "carousel", true);
    const before = m.mushrooms.map((d) => ({ ...d.pos }));
    expect(before.length).toBeGreaterThan(0);
    run(m, 2);
    expect(m.mushrooms.map((d) => d.pos)).toEqual(before);
  });

  it("takes the lid and tins on the slice too", () => {
    const m = fight(["a", "b"], "gate");
    skipTo(m, SUMO.platform.dropAt - 1);
    m.lid.tilt = null;
    m.lid.pos = { x: RADIUS - LID.inset, y: 0 };
    m.tins.tins = [{ id: 1, pos: { x: 8, y: 0 } }];
    run(m, 1.2);
    expect(m.lid.pos).toBeNull();
    expect(m.tins.tins.every((b) => onFloor(b.pos, true))).toBe(true);
  });

  it("ends at four minutes, the most points winning", () => {
    const m = fight();
    fell(m, "b", "a");
    skipTo(m, END);
    const events = run(m, 0.2);
    expect(m.phase).toBe("final");
    const all = [...events, ...run(m, SUMO.match.final + 0.1)];
    expect(ofType(all, "end")).toHaveLength(1);
    expect(m.phase).toBe("over");
    m.update(5);
    expect(m.takeEvents()).toEqual([]);
    expect(m.result().scores).toEqual([
      { playerId: "a", score: 1 },
      { playerId: "b", score: 0 },
    ]);
  });

  it("plays sudden death on a tie until one of the tied scores", () => {
    const m = fight(["a", "b", "c"]);
    fell(m, "c", "a");
    fell(m, "a", "b");
    run(m, SUMO.match.respawn + 0.1);
    skipTo(m, END + 0.1);
    expect([m.phase, m.sudden]).toEqual(["fight", true]);
    m.takeEvents();
    // A point for somebody who is not tied settles nothing.
    fell(m, "a", "c");
    expect(m.phase).toBe("fight");
    run(m, SUMO.match.respawn + 0.1);
    const events = fell(m, "c", "b");
    expect(ofType(events, "win")).toEqual([{ type: "win", id: "b" }]);
    expect(m.phase).toBe("final");
  });

  it("gives up sudden death after a minute, as a tie", () => {
    const m = fight();
    skipTo(m, END + 0.1);
    skipTo(m, END + SUMO.match.suddenLimit + 0.2);
    expect(ofType(m.takeEvents(), "win")).toEqual([{ type: "win", id: null }]);
    expect(m.phase).toBe("final");
  });

  it("scores nothing for a fall after the end", () => {
    const m = fight();
    fell(m, "b", "a");
    skipTo(m, END);
    run(m, 0.2);
    fell(m, "a", "b");
    expect([...m.points.values()]).toEqual([1, 0]);
  });

  it("does not leave one who holds Dash through the respawn stuck", () => {
    const m = fight();
    dash(m, "b", true);
    fell(m, "b", null);
    run(m, SUMO.match.respawn + SUMO.charge.dizzyAfter + SUMO.stun.time + 0.3);
    expect(["walk", "charge"]).toContain(get(m, "b").mode);
  });
});

/** A roll at "b" in the middle, who has `meter`; returns him just after the hit. */
function struck(meter: number, fast = SUMO.launch.max) {
  const m = fight(["a", "b", "c"], "gate");
  const b = place(m, "b", 0, 0);
  b.meter = meter;
  place(m, "c", 0, -8);
  roll(m, "a", -2.6, 0, 0).vel.x = fast;
  const events = run(m, 1, () => speed(b) > 0.5);
  return { m, b, events };
}

describe("the meter", () => {
  it("fills for the one hit, more for a harder hit", () => {
    const hard = struck(0);
    expect(hard.b.meter).toBeGreaterThan(struck(0, 9).b.meter);
    expect(hard.b.meter).toBeGreaterThan(0.2);
    expect(get(hard.m, "a").meter).toBe(0);
  });

  it("throws a battered wrestler further", () => {
    expect(speed(struck(0.6).b) / speed(struck(0).b)).toBeCloseTo(knockback(0.6) / knockback(0), 1);
  });

  it("clears the platform from the middle with a full charge into a full meter", () => {
    const { m, b } = struck(0.99);
    run(m, 3);
    expect(b.mode).toBe("out");
    expect(m.points.get("a")).toBe(1);
  });

  it("stuns for a while when it fills, sliding but not steering", () => {
    const { m, b, events } = struck(0.9, 8);
    expect(b.mode).toBe("stunned");
    expect(ofType(events, "stun")).toEqual([{ type: "stun", id: "b", cause: "meter" }]);
    stick(m, "b", 0, 1);
    m.update(SUMO.stun.time - 0.1);
    expect(b.mode).toBe("stunned");
    expect(b.pos.y).toBeCloseTo(0);
    m.update(0.2);
    expect(b.mode).toBe("walk");
  });

  it("empties on a knockout and stays after a fall of one's own", () => {
    for (const [by, left] of [
      ["a", 0],
      [null, 0.7],
    ] as const) {
      const m = fight();
      get(m, "b").meter = 0.7;
      fell(m, "b", by);
      run(m, SUMO.match.respawn + 0.1);
      expect(get(m, "b").meter).toBe(left);
    }
  });
});

/** Holds A for `held` s with "b" standing right in front, then lets go. */
function slapping(held: number, ready: (b: Wrestler) => void = () => {}) {
  const m = fight();
  const a = place(m, "a", 0, 0, 0);
  const b = place(m, "b", TOUCHING + 0.3, 0, Math.PI);
  ready(b);
  dash(m, "a", true);
  m.update(held);
  dash(m, "a", false);
  return { m, a, b, events: m.takeEvents() };
}

describe("slap", () => {
  it("is what a tap does, and a hold rolls", () => {
    expect(slapping(0.1).a.mode).toBe("slap");
    expect(slapping(SUMO.slap.tap + 0.05).a.mode).toBe("roll");
  });

  it("nudges a walker and fills a little of their meter", () => {
    const { b, events } = slapping(0.1);
    expect(b.vel.x).toBeGreaterThan(3);
    expect(b.meter).toBeCloseTo(SUMO.slap.meter);
    expect(b.mode).toBe("walk");
    expect(ofType(events, "slap")).toHaveLength(1);
    expect(ofType(events, "stun")).toEqual([]);
  });

  it.each([0, SUMO.guard.window + 0.4])("stuns one who has been charging for %s s", (held) => {
    const { b, events } = slapping(0.1, (b) => {
      setMode(b, "charge");
      b.modeTime = held;
    });
    expect(b.mode).toBe("stunned");
    expect(ofType(events, "stun")).toEqual([{ type: "stun", id: "b", cause: "slap" }]);
  });

  it("keeps the slapper busy for a moment", () => {
    const { m, a } = slapping(0.1);
    m.update(SUMO.slap.time - 0.05);
    expect(a.mode).toBe("slap");
    m.update(0.1);
    expect(a.mode).toBe("walk");
  });

  it.each([[["a", "b"]], [["b", "a"]]])(
    "stuns the one still holding when two tap close together, listed as %s",
    (ids) => {
      const m = fight(ids);
      place(m, "a", 0, 0, 0);
      place(m, "b", TOUCHING + 0.3, 0, Math.PI);
      dash(m, "a", true);
      m.update(0.05);
      dash(m, "b", true);
      m.update(0.05);
      dash(m, "a", false);
      dash(m, "b", false);
      expect(get(m, "b").mode).toBe("stunned");
      expect(get(m, "a").mode).toBe("slap");
    },
  );
});

/** A roll into the front of "b", who has been charging for `held` s. */
function rolledAt(held: number) {
  const m = fight();
  const b = place(m, "b", 0, 0, Math.PI);
  setMode(b, "charge");
  b.modeTime = held;
  const a = roll(m, "a", -TOUCHING - 0.2, 0, 0);
  run(m, 0.1);
  return { a, b };
}

describe("timed guard", () => {
  it("stuns whoever rolls into it in its first moment", () => {
    const { a, b } = rolledAt(0);
    expect(a.mode).toBe("stunned");
    expect(a.vel.x).toBeLessThan(0);
    expect(b.mode).toBe("charge");
    expect(b.meter).toBe(0);
  });

  it("is gone after that", () => {
    const { a, b } = rolledAt(SUMO.guard.window + 0.1);
    expect(a.mode).not.toBe("stunned");
    expect(b.mode).toBe("walk");
    expect(b.meter).toBeGreaterThan(0);
  });
});

/** "a" has just rolled into the stunned "b" and holds them, at the centre. */
function grabbing(ids = ["a", "b", "c"]) {
  const m = fight(ids);
  const b = place(m, "b", 0, 0);
  setMode(b, "stunned");
  place(m, "c", 0, -9);
  const a = roll(m, "a", -TOUCHING - 0.2, 0, 0);
  const events = run(m, 0.5, () => a.mode === "grab");
  return { m, a, b, events };
}

describe("grab and throw", () => {
  it("grabs a stunned wrestler instead of shoving", () => {
    const { a, b, events } = grabbing();
    expect([a.mode, b.mode]).toEqual(["grab", "held"]);
    expect(ofType(events, "grab")).toEqual([{ type: "grab", by: "a", to: "b" }]);
    expect(ofType(events, "hit")).toEqual([]);
  });

  it("reaches for one a little off to the side, and pulls him in without a jump", () => {
    const m = fight(["a", "b", "c"]);
    const b = place(m, "b", 0, TOUCHING + SUMO.grab.reach - 0.1);
    setMode(b, "stunned");
    place(m, "c", 0, -9);
    const a = roll(m, "a", -4, 0, 0);
    let jump = 0;
    let before = { ...b.pos };
    run(m, 1, () => {
      jump = Math.max(jump, Math.hypot(b.pos.x - before.x, b.pos.y - before.y));
      before = { ...b.pos };
      return a.modeTime > 0.3 && a.mode === "grab";
    });
    expect([a.mode, b.mode]).toEqual(["grab", "held"]);
    // m in one step of 1/120 s
    expect(jump).toBeLessThan(0.4);
  });

  it("throws by itself the way the stick points", () => {
    const { m, b } = grabbing();
    stick(m, "a", 0, 1);
    const events = run(m, SUMO.grab.time + 0.1);
    expect(ofType(events, "throw")).toEqual([{ type: "throw", by: "a", to: "b" }]);
    run(m, SUMO.grab.flight);
    expect(b.mode).not.toBe("thrown");
    expect(b.pos.y).toBeGreaterThan(8);
  });

  it("throws a full meter off the platform from the middle, for the grabber's point", () => {
    const { m, b } = grabbing();
    b.meter = 1;
    stick(m, "a", 0, 1);
    run(m, SUMO.grab.time + SUMO.grab.flight + 0.2);
    expect(b.mode).toBe("out");
    expect(m.points.get("a")).toBe(1);
  });

  it("frees the victim when the grabber is rolled into", () => {
    const { m, a, b } = grabbing();
    place(m, "c", a.pos.x, a.pos.y - 3);
    roll(m, "c", a.pos.x, a.pos.y - TOUCHING - 0.2, Math.PI / 2);
    const events = run(m, 0.2);
    expect(ofType(events, "break")).toEqual([{ type: "break", by: "a", to: "b" }]);
    expect(b.mode).not.toBe("held");
    expect(a.mode).not.toBe("grab");
  });

  it("frees the victim when the grabber falls", () => {
    const { m, a, b } = grabbing();
    a.pos = { x: 50, y: 0 };
    run(m, 0.1);
    expect(a.mode).toBe("out");
    expect(b.mode).toBe("walk");
  });

  it("finishes a throw that the end of the match interrupts, for no point", () => {
    const { m, b } = grabbing(["a", "b", "c"]);
    b.meter = 1;
    m.points.set("c", 1);
    stick(m, "a", 0, 1);
    m.time = SUMO.match.time - 0.1;
    run(m, SUMO.grab.time + SUMO.grab.flight);
    expect(m.phase).toBe("final");
    expect(b.mode).toBe("out");
    expect(m.points.get("a")).toBe(0);
  });

  it("cannot grab or hit someone already held or thrown", () => {
    const { m, b } = grabbing();
    const c = roll(m, "c", b.pos.x, b.pos.y - TOUCHING, Math.PI / 2);
    b.vel = { x: 0, y: 0 };
    const held = { ...b.pos };
    m.update(STEP);
    expect(c.mode).toBe("roll");
    expect(Math.hypot(b.pos.x - held.x, b.pos.y - held.y)).toBeLessThan(0.5);
  });
});

/** A fight with the lid up, to the right of the centre. */
function lided() {
  const m = fight(["a", "b", "c"]);
  const x = RADIUS - LID.inset;
  m.lid.pos = { x, y: 0 };
  // Clear of the striker's way back.
  place(m, "b", 0, 5);
  place(m, "c", 0, -8);
  return { m, x };
}

/** "a" rolls into the lid; returns the events of that. */
function strike() {
  const { m, x } = lided();
  const a = roll(m, "a", x - SUMO.radius - LID.radius - 0.2, 0, 0);
  const events = run(m, 0.3);
  return { m, a, events };
}

describe("the lid in the fight", () => {
  it("tips away from itself after a roll strikes it, once the warning is over", () => {
    const { m, events } = strike();
    expect(ofType(events, "lid")).toMatchObject([{ by: "a" }]);
    expect(m.lid.pos).toBeNull();
    const b = get(m, "b");
    run(m, 1);
    expect(b.pos.x).toBeCloseTo(0);
    expect(ofType(run(m, LID.warn), "tip")).toHaveLength(1);
    expect(b.pos.x).toBeLessThan(-1);
  });

  it("ignores walkers and slaps", () => {
    const { m, x } = lided();
    const at = x - SUMO.radius - LID.radius;
    place(m, "a", at, 0, 0);
    dash(m, "a", true);
    dash(m, "a", false);
    stick(m, "a", 1, 0);
    run(m, 1);
    expect(m.lid.tilt).toBeNull();
    expect(m.lid.pos).not.toBeNull();
  });

  it("slides an idle wrestler off the edge, scoring for the striker", () => {
    const { m } = strike();
    place(m, "b", 1 - RADIUS, 0);
    run(m, LID.warn + LID.tip);
    expect(m.points.get("a")).toBe(1);
  });

  it("lets a walker hold their ground uphill", () => {
    const { m } = strike();
    // Out of the way: the striker comes rolling back.
    place(m, "a", 0, 9);
    const b = place(m, "b", 1 - RADIUS, 0);
    stick(m, "b", 1, 0);
    run(m, LID.warn + LID.tip);
    expect(b.mode).toBe("walk");
  });

  it("is over with the match", () => {
    const { m } = strike();
    m.points.set("c", 3);
    m.time = SUMO.match.time - 0.01;
    run(m, 0.1);
    expect(m.lid.tilt).toBeNull();
    expect(m.lid.pos).toBeNull();
  });
});

/** "a" rolls into a tin, with "b" standing 8 m beyond the centre line. */
function opened(ready: (b: Wrestler) => void = () => {}) {
  const m = fight();
  m.tins.tins = [{ id: 1, pos: { x: 0, y: 0 } }];
  const b = place(m, "b", 0, 8);
  ready(b);
  const a = roll(m, "a", -SUMO.radius - TIN.radius - 0.2, 0, 0);
  return { m, a, b, events: run(m, 0.1) };
}

describe("anchovy in the fight", () => {
  it("opens a tin a roll runs into, and rolls on", () => {
    const { m, a, events } = opened();
    expect(ofType(events, "tin")).toHaveLength(1);
    expect(ofType(events, "anchovy")).toEqual([{ type: "anchovy", by: "a", target: "b" }]);
    expect(a.mode).toBe("roll");
    expect(m.tins.tins).toEqual([]);
  });

  it("stuns through a guard, fills the meter and scores for the roller", () => {
    const { m, b } = opened((b) => {
      b.heading = -Math.PI / 2;
    });
    dash(m, "b", true);
    const events = run(m, 0.7);
    expect(ofType(events, "splat")).toMatchObject([{ id: "b" }]);
    expect(b.mode).toBe("stunned");
    expect(b.meter).toBeCloseTo(ANCHOVY.meter);
    expect(b.touchedBy).toBe("a");
  });

  it("stops a walker like a mushroom", () => {
    const m = fight();
    m.tins.tins = [{ id: 1, pos: { x: 0, y: 0 } }];
    const a = place(m, "a", -4, 0, 0);
    place(m, "b", 0, 9);
    stick(m, "a", 1, 0);
    run(m, 2);
    expect(a.pos.x).toBeLessThanOrEqual(-SUMO.radius - TIN.radius + 0.01);
    expect(m.tins.tins).toHaveLength(1);
  });
});

describe("respawn", () => {
  it("still brings one back when something stands on every spot", () => {
    const m = fight(["a", "b", "c"]);
    m.tins.tins = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      pos: startPose(i, 8, RADIUS / 2).pos,
    }));
    place(m, "a", 0, 0);
    fell(m, "b", null);
    run(m, SUMO.match.respawn + 0.1);
    expect(get(m, "b").mode).toBe("walk");
  });
});

describe("after the review", () => {
  it("scores in sudden death only for those who were level", () => {
    const m = fight(["a", "b", "c"]);
    m.points.set("a", 5).set("b", 5).set("c", 4);
    m.time = SUMO.match.time - STEP;
    run(m, 0.1);
    expect(m.sudden).toBe(true);
    fell(m, "b", "c");
    run(m, 0.1);
    expect(m.points.get("c")).toBe(4);
    expect(m.phase).toBe("fight");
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
      { button: "a" },
      { button: "a", down: 1 },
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
