import { beforeAll, describe, expect, it } from "vite-plus/test";
import { botPlayers, createBots } from "./bots.ts";
import type { Temper } from "./bots.ts";
import { SumoMatch } from "./match.ts";
import { SUMO } from "./sumo.ts";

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
  }, 60_000);

  it("last 15 to 45 s in the middle and never over a minute", () => {
    const times = rounds.map((r) => r.time).sort((a, b) => a - b);
    const median = (times[ROUNDS / 2 - 1] + times[ROUNDS / 2]) / 2;
    expect(median).toBeGreaterThanOrEqual(15);
    expect(median).toBeLessThanOrEqual(45);
    expect(times[ROUNDS - 1]).toBeLessThanOrEqual(60);
  });

  // Per seat, as one temper always holds two of the four.
  it.each(TEMPERS)("let no %s win more than 0.38 rounds per seat", (temper) => {
    const seats = sum((r) => r.tempers.filter((t) => t === temper).length);
    expect(sum((r) => (r.winner === temper ? 1 : 0)) / seats).toBeLessThanOrEqual(0.38);
  });

  it("are decided by the wrestlers: most falls are somebody's knockout", () => {
    expect(sum((r) => r.credited) / sum((r) => r.outs)).toBeGreaterThanOrEqual(0.6);
  });

  it("see a knockout straight after a drum bounce in at least every fifth round", () => {
    expect(sum((r) => r.banked)).toBeGreaterThanOrEqual(ROUNDS / 5);
  });
});

const BEGINNERS = 300;

const EIGHTH = Math.PI / 4; // rad between two directions of a D-pad

/**
 * Plays `id` like somebody new to the game: walks at whoever is nearest as seen 0.35 s ago, rolls
 * every second or so up to 0.25 rad wide, has some sense of the edge, never aims through a drum
 * and has the eight directions of a D-pad.
 */
function beginner(match: SumoMatch, id: string, random: () => number): () => void {
  const me = match.wrestlers.find((w) => w.id === id)!;
  const past: Array<Array<{ x: number; y: number }>> = [];
  let hold = 0;
  let wait = 0.5;
  let wide = 0;
  return () => {
    const others = match.wrestlers.filter((w) => w !== me && w.mode !== "out");
    past.push(others.map((w) => ({ ...w.pos })));
    const seen = past.length > 21 ? past.shift()! : past[0];
    if (match.phase !== "fight" || me.mode === "out" || seen.length === 0) {
      return;
    }
    const { x, y } = me.pos;
    const off = Math.hypot(x, y);
    const away = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    const rival = seen.reduce((a, b) => (away(b) < away(a) ? b : a));
    const home = Math.atan2(-y, -x);
    let heading =
      off > 0.65 * match.radius && hold <= 0 ? home : Math.atan2(rival.y - y, rival.x - x);
    const blocked = (h: number, reach: number) =>
      match.drums.some((d) => {
        const along = (d.pos.x - x) * Math.cos(h) + (d.pos.y - y) * Math.sin(h);
        const aside = (d.pos.y - y) * Math.cos(h) - (d.pos.x - x) * Math.sin(h);
        return along > 0 && along < reach && Math.abs(aside) < d.radius + SUMO.radius;
      });
    let dash = false;
    wait -= FRAME;
    if (hold > 0) {
      heading += wide;
      hold -= FRAME;
      dash = hold > 0;
      wait = dash ? wait : 0.4 + random() * 0.8;
    } else if (
      wait <= 0 &&
      away(rival) < 6 &&
      me.mode === "walk" &&
      !blocked(heading, away(rival))
    ) {
      const along = x * Math.cos(heading) + y * Math.sin(heading);
      const room = Math.sqrt(Math.max(0, along ** 2 - off ** 2 + match.radius ** 2)) - along;
      const { min, max } = SUMO.launch;
      const fastest = Math.sqrt(2 * SUMO.roll.drag * room * 1.1);
      hold = Math.min(0.3 + random() * 0.8, (fastest - min) / (max - min));
      wide = (random() * 2 - 1) * 0.25;
      dash = hold >= 0.1;
      if (!dash) {
        hold = 0;
        heading = home;
      }
    }
    const aimed = Math.round(heading / EIGHTH) * EIGHTH;
    match.input(id, { stick: { x: Math.cos(aimed), y: Math.sin(aimed) } });
    match.input(id, { button: "dash", down: dash });
  };
}

it(`give a beginner among three of them a fair chance over ${BEGINNERS} rounds`, () => {
  let wins = 0;
  let firstOut = 0;
  for (let seed = 1; seed <= BEGINNERS; seed++) {
    const random = seeded(seed * 7919);
    const match = new SumoMatch(["me", ...IDS.slice(1)], random);
    const drive = createBots(match, IDS.slice(1), random);
    const play = beginner(match, "me", random);
    let outs = 0;
    while (match.phase !== "roundEnd" && match.time < 90) {
      play();
      drive(FRAME);
      match.update(FRAME);
      for (const e of match.takeEvents()) {
        if (e.type === "out") {
          firstOut += outs === 0 && e.id === "me" ? 1 : 0;
          outs++;
        } else if (e.type === "win") {
          wins += e.id === "me" ? 1 : 0;
        }
      }
    }
  }
  expect(wins / BEGINNERS).toBeGreaterThanOrEqual(0.15);
  expect(firstOut / BEGINNERS).toBeLessThanOrEqual(0.45);
}, 60_000);
