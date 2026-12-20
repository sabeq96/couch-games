import { describe, expect, it } from "vite-plus/test";
import { formatPlace } from "./hud.ts";

describe("formatPlace", () => {
  it("formats places 1 to 4 as ordinals", () => {
    expect([1, 2, 3, 4].map(formatPlace)).toEqual(["1st", "2nd", "3rd", "4th"]);
  });
});
