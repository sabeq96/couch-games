import { describe, expect, it } from "vite-plus/test";
import { PLAYER_COLORS } from "../colors.ts";
import { createBots, botPlayers } from "./bots.ts";
import { KART } from "./kart.ts";
import { RACE, Race } from "./race.ts";
import { pointAt } from "./track.ts";

/** Repeatable random numbers in [0, 1). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

function field(bots: number, seed = 7) {
  const random = seeded(seed);
  const ids = botPlayers(bots).map((b) => b.id);
  const race = new Race(["me"], random, ids);
  const drive = createBots(race, ids, random);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      drive(1 / 60);
      race.update(1 / 60);
    }
  };
  return { race, run };
}

/** Speed of a bot at `along` after 1.5 s, racing a player stopped at 450 m. Both on straights. */
function speedAt(along: number): number {
  const { race, run } = field(1);
  race.update(RACE.countdown);
  const [me, bot] = race.karts;
  for (const [k, a] of [
    [me, 450],
    [bot, along],
  ] as const) {
    const { pos, heading } = pointAt(a);
    Object.assign(k, { pos: { ...pos }, heading, along: a, nextCheckpoint: 3 });
  }
  bot.speed = KART.maxSpeed;
  run(1.5);
  return bot.speed;
}

describe("bots", () => {
  it("have their own ids, names and colours", () => {
    const bots = botPlayers(7);
    for (const key of ["id", "name", "color"] as const) {
      expect(new Set(bots.map((b) => b[key])).size).toBe(7);
    }
  });

  it("take the colours the players leave", () => {
    const taken = [PLAYER_COLORS[0], PLAYER_COLORS[7]];
    const colors = botPlayers(6, taken).map((b) => b.color);
    expect(new Set([...taken, ...colors]).size).toBe(8);
  });

  it("all get round three laps, using items on the way", () => {
    const { race, run } = field(7);
    const used = new Set<string>();
    for (let s = 0; s < 280; s++) {
      run(1);
      for (const e of race.takeEvents()) {
        if (e.type === "use") {
          used.add(e.kartId);
        }
      }
    }
    const bots = race.karts.slice(1);
    expect(bots.filter((k) => k.lap === RACE.laps)).toHaveLength(7);
    expect(used.size).toBe(7);
  }, 30_000);

  it("ease off when far ahead of the player they race, and push when behind", () => {
    expect(speedAt(820)).toBeLessThan(speedAt(100) - 2);
  });
});
