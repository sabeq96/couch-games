import { describe, expect, it } from "vite-plus/test";
import {
  BOX_ROWS,
  CHECKPOINTS,
  DECOR,
  FENCE,
  JUMPS,
  TRACK,
  TREE_KINDS,
  TRACK_LENGTH,
  checkpointOf,
  gridSlots,
  inGap,
  locate,
  pointAt,
} from "./track.ts";
import type { Vec2 } from "./track.ts";

/** Signed heading change from `from` to `to` along the track. */
function turn(from: number, to: number): number {
  let total = 0;
  for (let a = from; a < to; a += 1) {
    const d = pointAt(a + 1).heading - pointAt(a).heading;
    total += Math.atan2(Math.sin(d), Math.cos(d));
  }
  return total;
}

/** Length of road around `along` whose heading stays within 0.05 rad of the heading there. */
function straightRun(along: number): number {
  const h = pointAt(along).heading;
  const same = (a: number) => {
    const d = pointAt(a).heading - h;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.05;
  };
  let back = 0;
  while (back < TRACK_LENGTH && same(along - back - 1)) {
    back++;
  }
  let ahead = 0;
  while (ahead < TRACK_LENGTH && same(along + ahead + 1)) {
    ahead++;
  }
  return back + ahead;
}

/** At least 40° either way. */
function big(t: number): boolean {
  return Math.abs(t) >= (40 * Math.PI) / 180;
}

function count(kind: string): number {
  return DECOR.filter((d) => d.kind === kind).length;
}

/** Shortest distance between two arc lengths on the closed track. */
function apart(a: number, b: number): number {
  const d = Math.abs(a - b) % TRACK_LENGTH;
  return Math.min(d, TRACK_LENGTH - d);
}

function onRoad(p: Vec2): boolean {
  return Math.abs(locate(p).lateral) <= TRACK.width / 2;
}

// A point `dist` metres to the right of the centre line at `along`.
function rightOf(along: number, dist: number): Vec2 {
  const { pos, heading } = pointAt(along);
  const h = heading + Math.PI / 2;
  return { x: pos.x + Math.cos(h) * dist, y: pos.y + Math.sin(h) * dist };
}

describe("track centre line", () => {
  it("starts at the first control point heading east", () => {
    const { pos, heading } = pointAt(0);
    const first = TRACK.points[0];
    expect(Math.hypot(pos.x - first.x, pos.y - first.y)).toBeLessThan(0.5);
    expect(Math.abs(heading)).toBeLessThan(0.2);
  });

  it("is a lap of 1,050–1,200 m", () => {
    expect(TRACK_LENGTH).toBeGreaterThanOrEqual(1050);
    expect(TRACK_LENGTH).toBeLessThanOrEqual(1200);
  });

  it("starts on a straight and has a back straight of at least 150 m", () => {
    expect(straightRun(0)).toBeGreaterThanOrEqual(40);
    expect(Math.max(...JUMPS.map((j) => straightRun(j.along)))).toBeGreaterThanOrEqual(150);
  });

  it("never turns tighter than the fence, so road edges and fences never fold", () => {
    // 4 m windows: the centre line is a ~1 m polyline, so shorter windows measure chord noise.
    let tightest = Infinity;
    for (let a = 0; a < TRACK_LENGTH; a += 0.5) {
      tightest = Math.min(tightest, 4 / Math.abs(turn(a, a + 4)));
    }
    expect(tightest).toBeGreaterThan(FENCE.offset + 2);
  });

  it("has a chicane: two opposite turns of at least 40° within 60 m", () => {
    let found = false;
    for (let a = 0; a < TRACK_LENGTH && !found; a += 5) {
      const first = turn(a, a + 25);
      const second = turn(a + 30, a + 60);
      found = big(first) && big(second) && Math.sign(first) !== Math.sign(second);
    }
    expect(found).toBe(true);
  });

  it("turns through two hairpins", () => {
    const hairpins: Array<number> = [];
    for (let a = 0; a < TRACK_LENGTH; a += 5) {
      // Heading change over the next 80 m.
      if (Math.abs(turn(a, a + 80)) > (5 * Math.PI) / 6) {
        hairpins.push(a);
      }
    }
    const separate = hairpins.filter((a, i) => i === 0 || a - hairpins[i - 1] > 100);
    expect(separate).toHaveLength(2);
  });

  it("locate inverts pointAt", () => {
    for (const a of [0, 0.25 * TRACK_LENGTH, 0.5 * TRACK_LENGTH, 0.9 * TRACK_LENGTH]) {
      const { along, lateral } = locate(pointAt(a).pos);
      expect(Math.abs(along - a)).toBeLessThan(1);
      expect(Math.abs(lateral)).toBeLessThan(0.1);
    }
  });

  it("measures lateral offset to the right of travel as positive", () => {
    for (const a of [0.1 * TRACK_LENGTH, 0.6 * TRACK_LENGTH]) {
      const five = rightOf(a, 5);
      expect(locate(five).lateral).toBeCloseTo(5, 0);
      expect(onRoad(five)).toBe(true);
      expect(onRoad(rightOf(a, 10))).toBe(false);
    }
  });

  it("splits the lap into checkpoints", () => {
    expect(checkpointOf(0)).toBe(0);
    expect(checkpointOf(TRACK_LENGTH - 0.01)).toBe(CHECKPOINTS - 1);
  });

  it("road never touches itself", () => {
    const step = 2;
    const samples: Array<{ along: number; pos: Vec2 }> = [];
    for (let a = 0; a < TRACK_LENGTH; a += step) {
      samples.push({ along: a, pos: pointAt(a).pos });
    }
    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const gap = samples[j].along - samples[i].along;
        if (Math.min(gap, TRACK_LENGTH - gap) <= 60) {
          continue;
        }
        const d = Math.hypot(
          samples[i].pos.x - samples[j].pos.x,
          samples[i].pos.y - samples[j].pos.y,
        );
        expect(d).toBeGreaterThanOrEqual(2 * FENCE.offset + 4);
      }
    }
  });
});

describe("grid, boxes and scenery", () => {
  it("places four distinct grid slots on the road behind the line", () => {
    const slots = gridSlots(4);
    expect(slots).toHaveLength(4);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      expect(onRoad(s.pos)).toBe(true);
      expect(checkpointOf(locate(s.pos).along)).toBe(CHECKPOINTS - 1);
      for (let j = i + 1; j < slots.length; j++) {
        const o = slots[j];
        expect(Math.hypot(s.pos.x - o.pos.x, s.pos.y - o.pos.y)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("has three rows of four boxes, all on the road", () => {
    expect(BOX_ROWS).toHaveLength(12);
    for (const b of BOX_ROWS) {
      expect(onRoad(b)).toBe(true);
    }
  });

  it("keeps all decor but the gantry outside the fence, and trees out of the chase camera's way", () => {
    for (const d of DECOR) {
      const clear = Math.abs(locate(d.pos).lateral);
      if (d.kind !== "gantry") {
        expect(clear).toBeGreaterThanOrEqual(FENCE.offset + 2);
      }
      if (TREE_KINDS.includes(d.kind)) {
        expect(clear).toBeGreaterThanOrEqual(FENCE.offset + 6);
      }
      expect(d.tint).toBeGreaterThanOrEqual(0);
      expect(d.tint).toBeLessThanOrEqual(1);
    }
  });

  it("has at least 400 trees of all five kinds, plus the set pieces", () => {
    const trees = DECOR.filter((d) => TREE_KINDS.includes(d.kind));
    expect(trees.length).toBeGreaterThanOrEqual(400);
    expect(new Set(trees.map((d) => d.kind)).size).toBe(5);
    expect(count("windmill")).toBe(1);
    expect(count("grandstand")).toBe(1);
    expect(count("gantry")).toBe(1);
    for (const kind of ["bush", "flowers", "rock", "house", "barn", "haystack", "tyres"]) {
      expect(count(kind)).toBeGreaterThan(0);
    }
  });
});

describe("jumps", () => {
  it("has two 10 m holes on straights, clear of the line, each other and the boxes", () => {
    expect(JUMPS).toHaveLength(2);
    const rows = [...new Set(BOX_ROWS.map((b) => Math.round(locate(b).along)))];
    expect(rows).toHaveLength(3);
    for (const j of JUMPS) {
      expect(j.gap).toBe(10);
      expect(straightRun(j.along)).toBeGreaterThanOrEqual(j.gap + 40);
      for (const end of [j.along, j.along + j.gap]) {
        expect(apart(end, 0)).toBeGreaterThanOrEqual(60);
        for (const row of rows) {
          expect(apart(end, row)).toBeGreaterThanOrEqual(60);
        }
      }
    }
    expect(apart(JUMPS[0].along, JUMPS[1].along)).toBeGreaterThanOrEqual(60 + JUMPS[0].gap);
  });

  it("inGap covers [along, along + gap) only", () => {
    for (const j of JUMPS) {
      expect(inGap(j.along)).toBe(j);
      expect(inGap(j.along + j.gap - 0.01)).toBe(j);
      expect(inGap(j.along - 0.01)).toBeNull();
      expect(inGap(j.along + j.gap)).toBeNull();
    }
  });
});
