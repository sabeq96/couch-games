import { describe, expect, it } from "vite-plus/test";
import type { Rect } from "./views.ts";
import { ChaseCamera, viewRects } from "./views.ts";
import { pointAt } from "./track.ts";

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe("viewRects", () => {
  it("gives a single player the whole screen", () => {
    expect(viewRects(1, 1600, 900)).toEqual({
      karts: [{ x: 0, y: 0, w: 1600, h: 900 }],
      overview: null,
    });
  });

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

  it("tiles odd sizes without gaps or overlap", () => {
    const { karts } = viewRects(4, 1601, 901);
    for (const r of karts) {
      expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1601 && r.y + r.h <= 901).toBe(true);
    }
    for (let i = 0; i < karts.length; i++) {
      for (let j = i + 1; j < karts.length; j++) {
        expect(overlaps(karts[i], karts[j])).toBe(false);
      }
    }
    // Inside the area and disjoint, so equal total area means no gaps.
    expect(karts.reduce((sum, r) => sum + r.w * r.h, 0)).toBe(1601 * 901);
  });
});

describe("ChaseCamera", () => {
  const { pos, heading } = pointAt(30);
  const heightAfter = (lift: number) => {
    const chase = new ChaseCamera();
    const kart = { pos, heading, slip: 0, along: 30, cut: null, fall: 0 };
    chase.follow(kart, 0);
    for (let i = 0; i < 120; i++) {
      chase.follow(kart, 1 / 60, lift);
    }
    return chase.camera.position.y;
  };

  it("rises with a kart in the air and never sinks with a kart in a pit", () => {
    const road = heightAfter(0);
    expect(heightAfter(3) - road).toBeCloseTo(3, 1);
    expect(heightAfter(-5)).toBeCloseTo(road);
  });
});
