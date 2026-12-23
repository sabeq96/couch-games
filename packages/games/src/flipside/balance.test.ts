import { expect, it } from "vite-plus/test";
import { createBots } from "./bots.ts";
import { FlipsideMatch } from "./match.ts";
import { IDS, seeded } from "./testing.ts";

const MATCHES = 40;
const LONGEST = 25 * 60; // s

it("lasts about 10 minutes, and is won in every way and from every corner", () => {
  const lengths: Array<number> = [];
  const ways = { collect: 0, conquer: 0, capture: 0 };
  const corners = [0, 0, 0, 0];
  for (let seed = 1; seed <= MATCHES; seed++) {
    const random = seeded(seed);
    const match = new FlipsideMatch(IDS, random);
    const drive = createBots(match, IDS, random);
    while (match.phase !== "over" && match.time < LONGEST) {
      drive(1 / 30);
      match.update(1 / 30);
      match.takeEvents();
    }
    lengths.push(match.time);
    if (match.winner) {
      const { id, how } = match.winner;
      ways[how]++;
      corners[match.board.castles.findIndex((c) => c.owner === id)]++;
    }
  }
  lengths.sort((a, b) => a - b);
  const median = lengths[MATCHES / 2];
  expect(median).toBeGreaterThanOrEqual(8 * 60);
  expect(median).toBeLessThanOrEqual(13 * 60);
  expect(lengths[Math.floor(MATCHES * 0.95)]).toBeLessThanOrEqual(20 * 60);
  expect(Math.min(...Object.values(ways))).toBeGreaterThanOrEqual(MATCHES * 0.1);
  expect(Math.max(...corners)).toBeLessThanOrEqual(MATCHES * 0.4);
}, 60_000);
