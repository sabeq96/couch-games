import { describe, expect, it } from "vite-plus/test";
import { paceOf } from "./pace.ts";

describe("paceOf", () => {
  it("is slow for 0.7 s after the match is decided, else normal", () => {
    expect(paceOf(0)).toBe(0.25);
    expect(paceOf(0.69)).toBe(0.25);
    expect(paceOf(0.7)).toBe(1);
    expect(paceOf(Infinity)).toBe(1);
  });
});
