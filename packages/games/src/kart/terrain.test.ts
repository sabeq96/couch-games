import { describe, expect, it } from "vite-plus/test";
import { BOARD, boardHeight, roadHeight, roadSlope, surfaceHeight } from "./terrain.ts";
import {
  BRIDGES,
  CUT_LENGTH,
  KICKERS,
  SHORTCUT,
  TRACK,
  TRACK_LENGTH,
  cutPointAt,
  locate,
  pointAt,
} from "./track.ts";

describe("road heights", () => {
  it("are never steeper than 20 %", () => {
    for (let a = 0; a < TRACK_LENGTH; a++) {
      expect(Math.abs(roadSlope(a))).toBeLessThan(0.2);
    }
  });

  it("leave the start and the road under the bridge flat", () => {
    for (let a = -20; a <= 20; a++) {
      expect(roadHeight(a)).toBe(0);
      for (const { under } of BRIDGES) {
        expect(roadHeight(under + a)).toBe(0);
      }
    }
  });

  it("carry the bridge high enough to drive under", () => {
    for (let a = -10; a <= 10; a++) {
      for (const { over } of BRIDGES) {
        expect(roadHeight(over + a)).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it("lift the kicker out of the sandbox", () => {
    for (const lip of KICKERS) {
      expect(roadHeight(lip)).toBeGreaterThan(1);
    }
  });

  it("keep the board flat wherever it still shares the road", () => {
    for (let d = 0; d <= CUT_LENGTH; d++) {
      const { pos } = cutPointAt(d);
      const hint = d < CUT_LENGTH / 2 ? SHORTCUT.from : SHORTCUT.to;
      const road = pointAt(locate(pos, hint).along).pos;
      if (Math.hypot(pos.x - road.x, pos.y - road.y) <= TRACK.width / 2) {
        expect(boardHeight(d)).toBe(0);
      }
    }
  });

  it("start and end the board at road level, and lie it low between", () => {
    expect(boardHeight(0)).toBe(0);
    expect(boardHeight(CUT_LENGTH)).toBe(0);
    expect(boardHeight(CUT_LENGTH / 2)).toBeCloseTo(BOARD.height);
    expect(surfaceHeight(300, null)).toBe(roadHeight(300));
    expect(surfaceHeight(300, CUT_LENGTH / 2)).toBe(boardHeight(CUT_LENGTH / 2));
  });
});
