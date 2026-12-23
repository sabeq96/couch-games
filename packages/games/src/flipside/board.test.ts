import { describe, expect, it } from "vite-plus/test";
import { flip, makeBoard, open, slide, steps, unfair } from "./board.ts";
import type { Tile } from "./board.ts";
import { FLIPSIDE, LARGE, SMALL } from "./config.ts";
import { SIDE, centre, distance, hexAt } from "./hex.ts";
import { IDS, seeded } from "./testing.ts";

it("finds the hex a place is in", () => {
  for (let q = -5; q <= 5; q++) {
    for (let r = -5; r <= 5; r++) {
      const { x, y } = centre({ q, r });
      expect(hexAt({ x: x + 0.9 * SIDE, y })).toEqual({ q, r });
      expect(hexAt({ x, y: y - 0.9 * SIDE })).toEqual({ q, r });
    }
  }
});

describe.each([
  ["large", LARGE, 91],
  ["small", SMALL, 63],
])("the %s board", (_name, size, count) => {
  const boards = Array.from({ length: 200 }, (_, i) => makeBoard(size, IDS, seeded(i + 1)));
  const all = (board: (typeof boards)[0], kind: string) =>
    board.tiles.filter((t) => t.place === kind);

  it("has every place, and all can be walked to", () => {
    for (const board of boards) {
      expect(board.tiles).toHaveLength(count);
      expect(new Set(board.castles.map((c) => c.owner))).toEqual(new Set(IDS));
      const far = steps(board.castles[0]);
      expect(board.tiles.filter((t) => t.place && !far.has(t))).toEqual([]);
      for (const kind of ["tradecamp", "barracks", "elves", "bank", "hoard"]) {
        expect(all(board, kind)).toHaveLength(1);
      }
      expect(all(board, "tavern")).toHaveLength(2);
      expect(all(board, "tunnel")).toHaveLength(2);
    }
  });

  it("is fair", () => {
    for (const board of boards) {
      for (const castle of board.castles) {
        const near = (kind: string) =>
          Math.min(...all(board, kind).map((t) => distance(t.hex, castle.hex)));
        expect(near("gold_mine")).toBeLessThanOrEqual(3);
        expect(near("gem_mine")).toBeLessThanOrEqual(3);
        expect(near("tunnel")).toBeGreaterThanOrEqual(size.wild);
      }
      for (const kind of ["tradecamp", "barracks", "elves"]) {
        expect(unfair(all(board, kind)[0], board.castles)).toBeLessThanOrEqual(4);
      }
    }
  });

  it("has one river with bridges", () => {
    for (const board of boards) {
      const river = board.tiles.filter((t) => t.ground === "river");
      const seen = new Set<Tile>([river[0]]);
      for (const t of seen) {
        t.next.forEach((n) => n?.ground === "river" && seen.add(n));
      }
      expect(seen.size).toBe(river.length);
      expect(river.filter((t) => t.bridge).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("starts face down but for the castles and round them", () => {
    for (const board of boards) {
      expect(board.tiles.filter((t) => t.faceUp)).toHaveLength(28);
    }
  });
});

it("stops at a hex that is face down until it has turned over", () => {
  const board = makeBoard(LARGE, IDS, seeded(3));
  const inside = board.castles[0].next.find(
    (t) => t && open(t) && t.next.some((n) => n && !n.faceUp),
  )!;
  const way = inside.next.findIndex((n) => n && !n.faceUp);
  const dark = inside.next[way]!;
  dark.ground = "grass";
  const to = { x: dark.at.x - inside.at.x, y: dark.at.y - inside.at.y };
  const pos = { ...inside.at };
  expect(slide(board, pos, to, 0.5, open)).toContain(way);
  expect(board.at(pos)).toBe(inside);
  flip(board, dark);
  expect(open(dark)).toBe(false);
  dark.age = FLIPSIDE.flip;
  for (let i = 0; i < 10; i++) {
    slide(board, pos, { x: to.x / 10, y: to.y / 10 }, 0.5, open);
  }
  expect(board.at(pos)).toBe(dark);
});
