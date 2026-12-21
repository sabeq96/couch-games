import { describe, expect, it } from "vite-plus/test";
import { pickConditions } from "./conditions.ts";

describe("pickConditions", () => {
  it("gives every mix of setting, time and weather except a wet desert", () => {
    const seen = new Set<string>();
    const steps = [0, 0.25, 0.5, 0.75, 0.99];
    for (const a of steps) {
      for (const b of steps) {
        for (const c of steps) {
          const rolls = [a, b, c];
          const { setting, time, weather } = pickConditions(() => rolls.shift()!);
          seen.add(`${setting} ${time} ${weather}`);
        }
      }
    }
    expect(seen.size).toBe(4 * 2 * 3 - 2);
    expect(seen).not.toContain("desert day wet");
    expect(seen).not.toContain("desert night wet");
  });
});
