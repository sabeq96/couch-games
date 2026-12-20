import { describe, expect, it } from "vite-plus/test";
import { rollItem } from "./items.ts";

describe("rollItem", () => {
  it("never gives the leader a rocket", () => {
    for (let i = 0; i < 200; i++) {
      expect(rollItem(0, 4, () => i / 200)).not.toBe("rocket");
    }
  });

  it("can give last place a rocket", () => {
    expect(rollItem(3, 4, () => 0.999)).toBe("rocket");
  });

  it("treats rank 1 of 2 as the back", () => {
    expect(rollItem(1, 2, () => 0.999)).toBe("rocket");
    expect(rollItem(0, 2, () => 0.999)).not.toBe("rocket");
  });
});
