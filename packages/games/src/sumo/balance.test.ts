import { beforeAll, describe, expect, it } from "vite-plus/test";
import { botPlayers, createBots } from "./bots.ts";
import type { Temper } from "./bots.ts";
import { SumoMatch } from "./match.ts";

const ROUNDS = 200;
const FRAME = 1 / 60;
const TEMPERS: ReadonlyArray<Temper> = ["bully", "turtle", "trickster"];
const IDS = botPlayers(4, []).map((b) => b.id);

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

/** One round between the three tempers and a random fourth, in random seats on a random layout. */
function playRound(seed: number) {
  const random = seeded(seed);
  const tempers = [...TEMPERS, TEMPERS[Math.floor(random() * 3)]]
    .map((temper) => ({ temper, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map((t) => t.temper);
  const match = new SumoMatch(IDS, random);
  const drive = createBots(match, IDS, random, tempers);
  const bounced = new Map<string, number>();
  let outs = 0;
  let credited = 0;
  let banked = 0;
  let winner: Temper | null = null;
  // The limit only stops a broken round from running forever; it is past the longest allowed.
  while (match.phase !== "roundEnd" && match.time < 90) {
    drive(FRAME);
    match.update(FRAME);
    for (const e of match.takeEvents()) {
      if (e.type === "drum") {
        bounced.set(e.id, match.time);
      } else if (e.type === "win" && e.id !== null) {
        winner = tempers[IDS.indexOf(e.id)];
      } else if (e.type === "out") {
        outs++;
        if (e.by !== null) {
          credited++;
          banked += match.time - (bounced.get(e.by) ?? -Infinity) <= 1.5 ? 1 : 0;
        }
      }
    }
  }
  return { time: match.time, tempers, winner, outs, credited, banked };
}

describe("200 rounds between four bots", () => {
  let rounds: Array<ReturnType<typeof playRound>> = [];
  const sum = (of: (r: (typeof rounds)[number]) => number) => rounds.reduce((n, r) => n + of(r), 0);

  beforeAll(() => {
    rounds = Array.from({ length: ROUNDS }, (_, i) => playRound(i + 1));
  });

  it("last 15 to 45 s in the middle and never over a minute", () => {
    const times = rounds.map((r) => r.time).sort((a, b) => a - b);
    const median = (times[ROUNDS / 2 - 1] + times[ROUNDS / 2]) / 2;
    expect(median).toBeGreaterThanOrEqual(15);
    expect(median).toBeLessThanOrEqual(45);
    expect(times[ROUNDS - 1]).toBeLessThanOrEqual(60);
  });

  // Per seat, as one temper always holds two of the four.
  it.each(TEMPERS)("let no %s win more than 0.45 rounds per seat", (temper) => {
    const seats = sum((r) => r.tempers.filter((t) => t === temper).length);
    expect(sum((r) => (r.winner === temper ? 1 : 0)) / seats).toBeLessThanOrEqual(0.45);
  });

  it("are decided by the wrestlers: most falls are somebody's knockout", () => {
    expect(sum((r) => r.credited) / sum((r) => r.outs)).toBeGreaterThanOrEqual(0.6);
  });

  it("see some knockouts straight after a drum bounce", () => {
    expect(sum((r) => r.banked)).toBeGreaterThan(0);
  });
});
