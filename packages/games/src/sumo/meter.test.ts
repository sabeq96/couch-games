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

  it("stuns for as long as told, keeping him sliding as fast as he went", () => {
    const w = newWrestler("a");
    // For as long as it takes to slow down to where his feet hold again.
    w.vel = { x: SUMO.grip.found + SUMO.grip.knocked, y: 0 };
    stun(w, 1.5);
    expect(w.mode).toBe("stunned");
    expect(w.knocked).toBeCloseTo(1);
    expect(w.stun).toBe(1.5);
  });
});
