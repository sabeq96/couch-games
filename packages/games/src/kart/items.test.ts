import { describe, expect, it } from "vite-plus/test";
import { rollItem } from "./items.ts";

describe("rollItem", () => {
  it("gives every item equally often", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 500; i++) {
      const item = rollItem(() => i / 500);
      counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    expect(Object.fromEntries(counts)).toEqual({
      banana: 100,
      bomb: 100,
      rocket: 100,
      shield: 100,
      speed: 100,
    });
  });
});
