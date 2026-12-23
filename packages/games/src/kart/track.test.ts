import { describe, expect, it } from "vite-plus/test";
import {
  BOX_ROWS,
  BRIDGE,
  CHECKPOINTS,
  CUT_LENGTH,
  FENCE,
  KICKERS,
  PAD,
  PADS,
  SHORTCUT,
  TRACK,
  TRACK_LENGTH,
  apart,
  checkpointOf,
  cutAlong,
  cutPointAt,
  gridSlots,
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

/** Shortest distance between two arc lengths on the closed track. */
function between(a: number, b: number): number {
  const d = Math.abs(a - b) % TRACK_LENGTH;
  return Math.min(d, TRACK_LENGTH - d);
}

const gap = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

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

  it("is a lap of 1,350–1,500 m", () => {
    expect(TRACK_LENGTH).toBeGreaterThanOrEqual(1350);
    expect(TRACK_LENGTH).toBeLessThanOrEqual(1500);
  });

  it("starts on a straight", () => {
    expect(straightRun(0)).toBeGreaterThanOrEqual(40);
  });

  it("never turns tighter than the fence, so road edges and fences never fold", () => {
    // 4 m windows: the centre line is a ~1 m polyline, so shorter windows measure chord noise.
    let tightest = Infinity;
    for (let a = 0; a < TRACK_LENGTH; a += 0.5) {
      tightest = Math.min(tightest, 4 / Math.abs(turn(a, a + 4)));
    }
    expect(tightest).toBeGreaterThan(FENCE.offset + 2);
  });

  it("locate inverts pointAt", () => {
    for (const a of [0, 0.25 * TRACK_LENGTH, 0.5 * TRACK_LENGTH, 0.9 * TRACK_LENGTH]) {
      const { along, lateral } = locate(pointAt(a).pos, a);
      expect(Math.abs(along - a)).toBeLessThan(1);
      expect(Math.abs(lateral)).toBeLessThan(0.1);
    }
  });

  it("measures lateral offset to the right of travel as positive", () => {
    for (const a of [0.3 * TRACK_LENGTH, 0.6 * TRACK_LENGTH]) {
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

  it("comes close to itself only where the bridge crosses the road", () => {
    const step = 2;
    const samples: Array<{ along: number; pos: Vec2 }> = [];
    for (let a = 0; a < TRACK_LENGTH; a += step) {
      samples.push({ along: a, pos: pointAt(a).pos });
    }
    for (const [i, one] of samples.entries()) {
      for (const other of samples.slice(i + 1)) {
        if (between(one.along, other.along) > 60 && !apart(one.along, other.along)) {
          expect(gap(one.pos, other.pos)).toBeGreaterThanOrEqual(2 * FENCE.offset + 4);
        }
      }
    }
  });
});

describe("bridge", () => {
  it("crosses the road below it in one spot", () => {
    expect(gap(pointAt(BRIDGE.under).pos, pointAt(BRIDGE.over).pos)).toBeLessThan(1);
    expect(apart(BRIDGE.under, BRIDGE.over)).toBe(true);
    expect(apart(BRIDGE.over, BRIDGE.under)).toBe(true);
    expect(apart(BRIDGE.under, BRIDGE.under)).toBe(false);
  });

  it("keeps a kart on its own road at the crossing", () => {
    for (const place of [BRIDGE.under, BRIDGE.over]) {
      for (let a = place - 20; a <= place + 20; a += 2) {
        expect(between(locate(pointAt(a).pos, a - 2).along, a)).toBeLessThan(1);
      }
    }
  });
});

describe("shortcut", () => {
  it("leaves the road and rejoins it heading the same way", () => {
    for (const [d, along] of [
      [0, SHORTCUT.from],
      [CUT_LENGTH, SHORTCUT.to],
    ]) {
      const [cut, road] = [cutPointAt(d), pointAt(along)];
      expect(gap(cut.pos, road.pos)).toBeLessThan(0.5);
      expect(Math.cos(cut.heading - road.heading)).toBeGreaterThan(0.95);
    }
  });

  it("is at least 60 m shorter than the road, and counts as the same way round", () => {
    expect(SHORTCUT.to - SHORTCUT.from - CUT_LENGTH).toBeGreaterThanOrEqual(60);
    expect(cutAlong(0)).toBe(SHORTCUT.from);
    expect(cutAlong(CUT_LENGTH)).toBeCloseTo(SHORTCUT.to);
  });

  it("jumps well away from the road", () => {
    const { lip, gap: hole } = SHORTCUT.jump;
    for (let d = lip - 5; d <= lip + hole + 5; d++) {
      const p = cutPointAt(d).pos;
      expect(gap(p, pointAt(locate(p).along).pos)).toBeGreaterThan(FENCE.offset + SHORTCUT.half);
    }
  });
});

describe("grid, boxes and scenery", () => {
  it("places eight distinct grid slots on the road behind the line", () => {
    const slots = gridSlots(8);
    expect(slots).toHaveLength(8);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      expect(onRoad(s.pos)).toBe(true);
      expect(checkpointOf(locate(s.pos).along)).toBe(CHECKPOINTS - 1);
      for (let j = i + 1; j < slots.length; j++) {
        expect(gap(s.pos, slots[j].pos)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("has three rows of four boxes, all on the road", () => {
    expect(BOX_ROWS).toHaveLength(12);
    for (const b of BOX_ROWS) {
      expect(onRoad(b.pos)).toBe(true);
    }
  });
});

describe("boost pads", () => {
  it("lie on the road, clear of the start line, the boxes, the kicker and the shortcut", () => {
    expect(PADS).toHaveLength(5);
    for (const pad of PADS) {
      expect(Math.abs(pad.lateral) + PAD.width / 2).toBeLessThanOrEqual(TRACK.width / 2);
      expect(between(pad.along, 0)).toBeGreaterThanOrEqual(30);
      for (const at of [...BOX_ROWS.map((b) => b.along), ...KICKERS, SHORTCUT.from]) {
        expect(between(pad.along, at)).toBeGreaterThanOrEqual(30);
      }
    }
  });
});
