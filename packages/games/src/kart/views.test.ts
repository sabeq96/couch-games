import { describe, expect, it } from "vite-plus/test";
import { viewRects } from "./views.ts";

describe("viewRects", () => {
  it("splits two players side by side", () => {
    expect(viewRects(2, 1600, 900)).toEqual({
      karts: [
        { x: 0, y: 0, w: 800, h: 900 },
        { x: 800, y: 0, w: 800, h: 900 },
      ],
      overview: null,
    });
  });

  it("gives three players three quadrants and the overview the fourth", () => {
    expect(viewRects(3, 1600, 900)).toEqual({
      karts: [
        { x: 0, y: 0, w: 800, h: 450 },
        { x: 800, y: 0, w: 800, h: 450 },
        { x: 0, y: 450, w: 800, h: 450 },
      ],
      overview: { x: 800, y: 450, w: 800, h: 450 },
    });
  });

  it("gives four players the quadrants in reading order", () => {
    expect(viewRects(4, 1600, 900)).toEqual({
      karts: [
        { x: 0, y: 0, w: 800, h: 450 },
        { x: 800, y: 0, w: 800, h: 450 },
        { x: 0, y: 450, w: 800, h: 450 },
        { x: 800, y: 450, w: 800, h: 450 },
      ],
      overview: null,
    });
  });
});
