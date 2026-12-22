import { describe, expect, it } from "vite-plus/test";
import { RINGS } from "./arena.ts";
import { shed, stepRing } from "./stageMotion.ts";
import { SUMO } from "./sumo.ts";

const { drops, crumble } = SUMO.platform;

describe("rings", () => {
  const whole = { radius: RINGS[0], cracking: null, time: 0 };

  it("falls once the platform is smaller than the ring", () => {
    const look = { crack: 0.9, fall: 0 };
    stepRing(look, 0, { radius: RINGS[1], cracking: null, time: drops[0] }, false, 0.1);
    expect(look).toEqual({ crack: 1, fall: 0.1 });
  });

  it("is whole and unscorched in the first frame of a new round", () => {
    for (const look of [
      { crack: 1, fall: 5 },
      { crack: 1, fall: 0.2 },
      { crack: 0.8, fall: 0 },
    ]) {
      stepRing(look, 0, whole, true, 1 / 60);
      expect(look).toEqual({ crack: 0, fall: 0 });
    }
  });

  it("cools down when the round ends before it drops", () => {
    const look = { crack: 0.9, fall: 0 };
    stepRing(look, 0, { ...whole, time: 14.7 }, false, 0.1);
    expect(look.crack).toBeCloseTo(0.6);
  });
});

/** Lumps in 5 s of a match shown at `hz` and slowed to `pace`; the match moves in fixed steps. */
function lumps(hz: number, pace: number): number {
  const state = { before: RINGS[0] as number, due: 0 };
  let count = 0;
  for (let frame = 0; frame <= (5 * hz) / pace; frame++) {
    const time = Math.floor((frame * pace) / hz / SUMO.step + 1e-6) * SUMO.step;
    count += shed(state, RINGS[3] * (1 - time / crumble));
  }
  return count;
}

describe("lumps off the core", () => {
  it("breaks off as many per second of the match at any frame rate and pace", () => {
    for (const [hz, pace] of [
      [60, 1],
      [240, 1],
      [60, 0.25],
      [240, 0.25],
      [20, 2.5],
    ]) {
      expect(Math.abs(lumps(hz, pace) - 80), `${hz} Hz × ${pace}`).toBeLessThanOrEqual(2);
    }
  });

  it("breaks off none when a ring drops, a round starts or nothing moves", () => {
    const state = { before: RINGS[2] as number, due: 0 };
    expect(shed(state, RINGS[3])).toBe(0);
    expect(shed(state, RINGS[3])).toBe(0);
    expect(shed(state, RINGS[0])).toBe(0);
  });
});
