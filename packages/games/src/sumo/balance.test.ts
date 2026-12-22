import { beforeAll, describe, expect, it } from "vite-plus/test";
import { botPlayers, createBots } from "./bots.ts";
import type { Temper } from "./bots.ts";
import { SumoMatch } from "./match.ts";
import { SUMO } from "./sumo.ts";

const MATCHES = 40;
const FRAME = 1 / 60;
const TEMPERS: ReadonlyArray<Temper> = ["bully", "turtle", "trickster"];
const IDS = botPlayers(4, []).map((b) => b.id);
const WAYS = ["shove", "throw", "tilt", "mushroom"] as const;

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

/** One match between the three tempers and a random fourth, in random seats on a random layout. */
function playMatch(seed: number) {
  const random = seeded(seed);
  const tempers = [...TEMPERS, TEMPERS[Math.floor(random() * 3)]]
    .map((temper) => ({ temper, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map((t) => t.temper);
  const match = new SumoMatch(IDS, random);
  const drive = createBots(match, IDS, random, tempers);
  const thrown = new Map<string, number>();
  const bounced = new Map<string, number>();
  const knockouts: Array<{ at: number; way: (typeof WAYS)[number] }> = [];
  let winner: Temper | null = null;
  let helpless = 0;
  let frames = 0;
  // The limit only stops a broken match from running forever.
  while (match.phase !== "over" && match.time < 320) {
    drive(FRAME);
    match.update(FRAME);
    if (match.phase === "fight") {
      frames += IDS.length;
      helpless += match.wrestlers.filter((w) => w.mode === "stunned" || w.mode === "held").length;
    }
    for (const e of match.takeEvents()) {
      if (e.type === "throw") {
        thrown.set(e.to, match.time);
      } else if (e.type === "mushroom") {
        bounced.set(e.id, match.time);
      } else if (e.type === "win" && e.id !== null) {
        winner = tempers[IDS.indexOf(e.id)];
      } else if (e.type === "out" && e.by !== null && match.phase === "fight") {
        const lately = (at: number | undefined) => match.time - (at ?? -Infinity) <= 1.5;
        const way = lately(thrown.get(e.id))
          ? "throw"
          : match.lid.tilt
            ? "tilt"
            : lately(bounced.get(e.id)) || lately(bounced.get(e.by))
              ? "mushroom"
              : "shove";
        knockouts.push({ at: match.time, way });
      }
    }
  }
  return { time: match.time, tempers, winner, knockouts, helpless: helpless / frames };
}

describe("40 matches between four bots", () => {
  let matches: Array<ReturnType<typeof playMatch>> = [];
  const all = () => matches.flatMap((m) => m.knockouts);

  beforeAll(() => {
    matches = Array.from({ length: MATCHES }, (_, i) => playMatch(i + 1));
  }, 240_000);

  it("end by five minutes", () => {
    expect(Math.max(...matches.map((m) => m.time))).toBeLessThanOrEqual(
      SUMO.match.time + SUMO.match.suddenLimit + FRAME,
    );
  });

  it("have knockouts enough, and not a flood", () => {
    const counts = matches.map((m) => m.knockouts.length).sort((a, b) => a - b);
    const median = (counts[MATCHES / 2 - 1] + counts[MATCHES / 2]) / 2;
    expect(median).toBeGreaterThanOrEqual(12);
    expect(median).toBeLessThanOrEqual(60);
  });

  it("have knockouts from the start, not only once the edge is gone", () => {
    expect(all().filter((k) => k.at < 120).length / all().length).toBeGreaterThanOrEqual(0.25);
  });

  it("see wrestlers go off in most of the ways there are", () => {
    const seen = WAYS.filter((way) => all().some((k) => k.way === way));
    expect(seen.length).toBeGreaterThanOrEqual(3);
  });

  // Per seat, as one temper always holds two of the four.
  it.each(TEMPERS)("let no %s win more than 0.45 matches per seat", (temper) => {
    const seats = matches.reduce((n, m) => n + m.tempers.filter((t) => t === temper).length, 0);
    const wins = matches.filter((m) => m.winner === temper).length;
    expect(wins / seats).toBeLessThanOrEqual(0.45);
  });

  it("do not leave anyone stunned or held for long", () => {
    const share = matches.reduce((n, m) => n + m.helpless, 0) / MATCHES;
    expect(share).toBeLessThan(0.2);
  });
});
