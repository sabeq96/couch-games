import { describe, expect, it } from "vite-plus/test";
import { HOOKS } from "./hooks.ts";
import type { VolleyEvent } from "./match.ts";
import { PACE, isBigMoment, paceOf } from "./pace.ts";

const POINT: VolleyEvent = { type: "point", team: "left", how: "spike", worth: 1 };

describe("slow motion", () => {
  it("runs at 0.4 for 0.8 s, then as usual", () => {
    expect(PACE).toEqual({ slow: 0.4, slowFor: 0.8 });
    expect(paceOf(0)).toBe(0.4);
    expect(paceOf(0.79)).toBe(0.4);
    expect(paceOf(0.8)).toBe(1);
    expect(paceOf(Infinity)).toBe(1);
  });

  it("is for the winning point and the point ending a hot rally", () => {
    expect(isBigMoment([POINT, { type: "win", team: "left" }], 0)).toBe(true);
    expect(isBigMoment([POINT], HOOKS.hotAt)).toBe(true);
    expect(isBigMoment([POINT], HOOKS.hotAt - 1)).toBe(false);
    expect(isBigMoment([{ type: "net" }], HOOKS.hotAt)).toBe(false);
  });
});
