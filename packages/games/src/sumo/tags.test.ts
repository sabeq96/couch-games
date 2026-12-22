import { describe, expect, it } from "vite-plus/test";
import { newTag, placeTags } from "./tags.ts";
import type { Tag } from "./tags.ts";

const at = (x: number, y: number): Tag => ({ ...newTag(), x, y, w: 80, h: 24, shown: true });
const overlap = (a: Tag, b: Tag) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 &&
  a.y - a.lift - a.h < b.y - b.lift &&
  b.y - b.lift - b.h < a.y - a.lift;
const settle = (tags: Array<Tag>, top = 0) => {
  for (let i = 0; i < 120; i++) {
    placeTags(tags, top, 1 / 60);
  }
};

describe("placeTags", () => {
  it("leaves tags with room where they are", () => {
    const tags = [at(100, 200), at(300, 200), at(100, 300)];
    settle(tags);
    expect(tags.map((t) => t.lift)).toEqual([0, 0, 0]);
  });

  it("stacks the tags of a bunch without overlap, the front one lowest", () => {
    const tags = [
      at(100, 290),
      at(120, 300),
      at(140, 295),
      at(90, 310),
      at(110, 285),
      at(130, 305),
    ];
    settle(tags);
    tags.forEach((a, i) => {
      for (const b of tags.slice(i + 1)) {
        expect(overlap(a, b)).toBe(false);
      }
    });
    expect(tags[3].lift).toBe(0);
  });

  it("moves softly", () => {
    const tags = [at(100, 300), at(110, 298)];
    placeTags(tags, 0, 1 / 60);
    expect(tags[1].lift).toBeLessThan(8);
  });

  it("ignores hidden tags", () => {
    const tags = [{ ...at(100, 300), shown: false }, at(110, 298)];
    settle(tags);
    expect(tags[1].lift).toBe(0);
  });

  it("keeps below the cards", () => {
    const tags = [at(100, 70)];
    settle(tags, 80);
    expect(tags[0].y - tags[0].lift - tags[0].h).toBeGreaterThanOrEqual(80 - 0.01);
  });

  it.each([
    [[at(100, 70), at(110, 74)]],
    [[at(100, 85), at(110, 90), at(120, 95), at(60, 140)]],
    [[at(100, 104), at(110, 104), at(130, 104)]],
  ])("keeps them apart where the cards leave no room to move up", (tags) => {
    settle(tags, 80);
    tags.forEach((a, i) => {
      expect(a.y - a.lift - a.h).toBeGreaterThanOrEqual(80 - 0.01);
      for (const b of tags.slice(i + 1)) {
        expect(overlap(a, b)).toBe(false);
      }
    });
  });
});
