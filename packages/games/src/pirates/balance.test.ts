import { expect, it } from "vite-plus/test";
import { createBots } from "./bots.ts";
import { CHEST_KINDS } from "./chests.ts";
import { LAYOUT_IDS } from "./sea.ts";
import { seeded, started } from "./testing.ts";

const MATCHES = 60;
const LONGEST = 480; // s

const middle = (all: Array<number>) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)];

/** What 60 matches of `count` bots are like. */
function play(count: number) {
  const ids = Array.from({ length: count }, (_, i) => `bot-${i}`);
  const lengths: Array<number> = [];
  const holds: Array<number> = [];
  let sinks = 0;
  for (let seed = 0; seed < MATCHES; seed++) {
    const random = seeded(seed + 1);
    const match = started(ids, LAYOUT_IDS[seed % LAYOUT_IDS.length], random);
    const drive = createBots(match, ids, random);
    const since = new Map(CHEST_KINDS.map((kind) => [kind, { holder: "", time: 0 }]));
    while (match.phase === "sail" && match.time < LONGEST + 10) {
      drive(1 / 60);
      match.update(1 / 60);
      sinks += match.takeEvents().filter((e) => e.type === "sink").length;
      for (const { kind, holder } of match.chests) {
        const was = since.get(kind)!;
        if (was.holder !== (holder ?? "")) {
          if (was.holder !== "") {
            holds.push(match.time - was.time);
          }
          since.set(kind, { holder: holder ?? "", time: match.time });
        }
      }
    }
    lengths.push(match.time);
  }
  return {
    median: middle(lengths),
    longest: Math.max(...lengths),
    hold: middle(holds),
    sinks: sinks / MATCHES,
  };
}

it("lasts about 3 to 5 minutes, and chests stay a while with whoever has them", () => {
  const { median, longest, hold } = play(4);
  expect(median).toBeGreaterThanOrEqual(180);
  expect(median).toBeLessThanOrEqual(300);
  expect(longest).toBeLessThanOrEqual(LONGEST);
  expect(hold).toBeGreaterThanOrEqual(5);
}, 60_000);
