import { describe, expect, it } from "vite-plus/test";
import { awards } from "./awards.ts";
import { SumoMatch } from "./match.ts";
import type { Stats } from "./sumo.ts";

/** A match whose stats are zero except as given. */
function match(stats: Record<string, Partial<Stats>>, wins: Record<string, number> = {}) {
  const m = new SumoMatch(Object.keys(stats), () => 0.5);
  for (const [id, s] of Object.entries(stats)) {
    Object.assign(m.stats.get(id)!, s);
    m.wins.set(id, wins[id] ?? 0);
  }
  return m;
}

describe("awards", () => {
  it("gives nothing for doing nothing", () => {
    expect(awards(match({ a: {}, b: {} }))).toEqual([]);
  });

  it("goes to whoever did the most", () => {
    const [award, ...rest] = awards(match({ a: { drums: 2 }, b: { drums: 5 }, c: {} }));
    expect(award.id).toBe("b");
    expect(rest).toEqual([]);
  });

  it("gives every stat its own short title", () => {
    const keys = ["knockouts", "drums", "selfOuts", "pickups", "blocked"] as const;
    const titles = keys.map((key) => {
      const given = awards(match({ a: { [key]: 1 }, b: {} }));
      expect(given).toHaveLength(1);
      return given[0].title;
    });
    expect(new Set(titles).size).toBe(keys.length);
    expect(Math.max(...titles.map((t) => t.length))).toBeLessThanOrEqual(20);
  });

  it("honours a round won without knocking anyone out", () => {
    const given = awards(match({ a: {}, b: {} }, { b: 1 }));
    expect(given.map((a) => a.id)).toEqual(["b"]);
  });

  it("gives at most three, to different people where possible", () => {
    const all = { knockouts: 9, drums: 9, selfOuts: 9, pickups: 9 };
    const given = awards(match({ a: all, b: { blocked: 1 }, c: {} }, { c: 1 }));
    expect(given).toHaveLength(3);
    expect(new Set(given.map((a) => a.id)).size).toBe(3);
  });

  it("passes a tied award on when that lets someone else in", () => {
    const given = awards(match({ a: { knockouts: 2, drums: 1 }, b: { knockouts: 2 } }));
    expect(new Set(given.map((a) => a.id))).toEqual(new Set(["a", "b"]));
  });

  it("gives one person several when nobody else earned any", () => {
    const given = awards(match({ a: { knockouts: 1, drums: 1 }, b: {} }));
    expect(given.map((a) => a.id)).toEqual(["a", "a"]);
    expect(given[0].title).not.toBe(given[1].title);
  });

  it("settles ties the same way every time", () => {
    const m = match({ a: { drums: 3 }, b: { drums: 3 } });
    expect(awards(m)).toEqual(awards(m));
    expect(awards(m)[0].id).toBe("a");
  });
});
