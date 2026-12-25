import { expect, it } from "vite-plus/test";
import { botPlayers, createBots } from "./bots.ts";
import { KART } from "./kart.ts";
import { RACE, Race } from "./race.ts";
import { angleDelta, offset } from "./track.ts";

/**
 * Someone on a phone for the first time: sees the race `LATE` s late, decides a few times a second,
 * and mostly pushes the stick all the way. The race has to be fun for them, not only for bots.
 */
const LATE = 0.31;
const DECIDES = 0.2;
const FULL = 0.75;
const DT = 1 / 60;

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

/** Four such people and four bots for `seconds`; how the people did. */
function race(seconds: number, seed: number) {
  const random = seeded(seed);
  const people = ["a", "b", "c", "d"];
  const bots = botPlayers(4).map((b) => b.id);
  const match = new Race(people, random, bots);
  const drive = createBots(match, bots, random);
  match.update(RACE.countdown);
  const seen: Array<
    Array<{ x: number; y: number; heading: number; along: number; speed: number }>
  > = [];
  const next = people.map(() => 0);
  let [slow, drifting, frames] = [0, 0, 0];
  for (let t = 0; t < seconds; t += DT) {
    seen.push(
      match.players.map(({ pos, heading, along, speed }) => ({ ...pos, heading, along, speed })),
    );
    const then = seen[Math.max(0, seen.length - 1 - Math.round(LATE / DT))];
    people.forEach((id, i) => {
      if (t < next[i]) {
        return;
      }
      next[i] = t + DECIDES * (0.7 + 0.6 * random());
      const s = then[i];
      const { pos } = offset(s.along + 10 + s.speed * 0.55, 0);
      const off = angleDelta(s.heading, Math.atan2(pos.y - s.y, pos.x - s.x));
      const want = Math.max(-1, Math.min(1, (off + (random() - 0.5) * 0.1) * 2.6));
      const x = Math.abs(want) < 0.14 ? 0 : random() < FULL ? Math.sign(want) : want;
      match.input(id, { stick: { x, y: 0 } });
      match.input(id, { button: "a", down: true });
    });
    drive(DT);
    match.update(DT);
    for (const k of match.players) {
      frames++;
      slow += t > 4 && k.speed < KART.maxSpeed * 0.6 ? 1 : 0;
      drifting += k.drift === 0 ? 0 : 1;
    }
  }
  return { slow: slow / frames, drifting, standings: match.standings(), people };
}

it("lets four beginners drive at speed, without drifting, and keep up with the bots", () => {
  const races = [1, 2].map((seed) => race(40, seed * 7919));
  const best = races.map(({ standings, people }) =>
    Math.min(...people.map((p) => standings.indexOf(p))),
  );
  for (const { slow, drifting } of races) {
    expect(slow).toBeLessThan(0.12);
    expect(drifting).toBe(0);
  }
  expect(Math.max(...best)).toBeLessThan(3);
}, 30_000);
