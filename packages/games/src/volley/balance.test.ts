import { describe, expect, it } from "vite-plus/test";
import { botPlayers, createBots } from "./bots.ts";
import { MATCH, VolleyMatch } from "./match.ts";

/** Repeatable random numbers in [0, 1). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Plays `matches` matches of four bots and counts what happened in them. */
function play(matches: number) {
  let ended = 0;
  /** Points by how they were won. */
  const points: Record<string, number> = {};
  const happened = { block: 0, drop: 0, super: 0, dive: 0 };
  let seconds = 0;
  for (let seed = 1; seed <= matches; seed++) {
    const random = seeded(seed);
    const ids = botPlayers(4, []).map((b) => b.id);
    const match = new VolleyMatch(ids, random);
    const drive = createBots(match, ids, random);
    for (let t = 0; t < 900 && match.phase !== "over"; t += MATCH.step) {
      drive(MATCH.step);
      match.update(MATCH.step);
      for (const e of match.takeEvents()) {
        if (e.type === "point") {
          points[e.how] = (points[e.how] ?? 0) + 1;
        } else if (e.type === "block" || e.type === "super" || e.type === "dive") {
          happened[e.type]++;
        } else if (e.type === "spike" && e.drop) {
          happened.drop++;
        }
      }
    }
    ended += match.phase === "over" ? 1 : 0;
    seconds += match.time;
  }
  return { ended, points, happened, seconds: seconds / matches };
}

describe("balance", () => {
  const matches = 30;
  const result = play(matches);

  it("ends every match", () => {
    expect(result.ended).toBe(matches);
  });

  it("has no one way of winning a point take most of them", () => {
    const { error = 0, serve = 0, ...ways } = result.points;
    const won = Object.values(ways).reduce((sum, n) => sum + n, 0);
    expect(won).toBeGreaterThan(error + serve);
    for (const [way, n] of Object.entries(ways)) {
      expect(n / won, way).toBeLessThanOrEqual(0.6);
    }
  });

  it.each(["block", "drop", "super", "dive"] as const)("sees a %s", (what) => {
    expect(result.happened[what]).toBeGreaterThan(0);
  });
});
