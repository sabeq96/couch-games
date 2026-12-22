import { describe, expect, it } from "vite-plus/test";
import { addMeter, knockback, stun } from "./meter.ts";
import { SUMO, newWrestler } from "./sumo.ts";

describe("meter", () => {
  it("sends a full one 2.5 times as fast as an empty one", () => {
    expect(knockback(1) / knockback(0)).toBeCloseTo(2.5);
  });

  it("says when it fills, and drops to half", () => {
    const w = newWrestler("a");
    expect(addMeter(w, 0.6)).toBe(false);
    expect(w.meter).toBeCloseTo(0.6);
    expect(addMeter(w, 0.5)).toBe(true);
    expect(w.meter).toBe(SUMO.meter.after);
  });

  it("stuns, keeping him sliding as fast as he went", () => {
    const w = newWrestler("a");
    w.vel = { x: 8.5, y: 0 };
    stun(w);
    expect(w.mode).toBe("stunned");
    expect(w.knocked).toBeCloseTo(1);
  });
});
