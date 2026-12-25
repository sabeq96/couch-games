// Whether people can play it: first-timers with a phone, as `testPerson.ts` has them, get the moves done.
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { CASUAL, CLUMSY, playPeople, rates } from "./testPerson.ts";
import type { Tally } from "./testPerson.ts";

type Played = ReturnType<typeof playPeople>;

const played = (matches: number, people: number, bots: number, skill = CASUAL): Array<Played> =>
  Array.from({ length: matches }, (_, i) => playPeople(i + 1, people, bots, skill));

const mean = (all: ReadonlyArray<Tally>, of: (t: Tally) => number) =>
  all.reduce((n, t) => n + of(t), 0) / all.length;

/** Share of the time someone could do nothing; a roll of their own does not count. */
const lost = (t: Tally) =>
  Object.entries(t.helpless).reduce((n, [why, s]) => n + (why === "roll" ? 0 : s), 0) / t.time;

describe("people who play for the first time", () => {
  let four: Array<Played> = [];
  let clumsy: Array<Played> = [];
  let mixed: Array<Played> = [];

  beforeAll(() => {
    four = played(6, 4, 0);
    clumsy = played(6, 4, 0, CLUMSY);
    // Knockouts vary a lot from match to match.
    mixed = played(16, 2, 2);
  }, 60_000);

  it("get what they press for more often than not", () => {
    const some = rates(four.flatMap((m) => m.tries));
    expect(some.rollHits).toBeGreaterThan(0.58);
    expect(some.slapLands).toBeGreaterThan(0.6);
    expect(some.thingWorks).toBeGreaterThan(0.55);
    // Hard, and against others who want the same one.
    expect(some.guardHolds).toBeGreaterThan(0.27);
    expect(some.grabWorks).toBeGreaterThan(0.19);
  });

  it("are not misread: a slow tap is a slap, and a press while busy still counts", () => {
    const some = rates(four.flatMap((m) => m.tries));
    expect(some.tapsMisread).toBeLessThan(0.05);
    expect(some.holdsMisread).toBeLessThan(0.05);
    expect(some.ignored).toBeLessThan(0.3);
    expect(rates(clumsy.flatMap((m) => m.tries)).tapsMisread).toBeLessThan(0.15);
  });

  it("do not do themselves in", () => {
    for (const matches of [four, clumsy]) {
      const all = matches.flatMap((m) => m.people);
      expect(mean(all, (t) => t.selfStuns)).toBeLessThan(0.3);
      expect(mean(all, (t) => t.rolledOff)).toBeLessThan(3);
      expect(mean(all, (t) => t.knockedOff)).toBeGreaterThan(2 * mean(all, (t) => t.rolledOff));
    }
  });

  it("have their wrestler in hand most of the time", () => {
    expect(
      mean(
        four.flatMap((m) => m.people),
        lost,
      ),
    ).toBeLessThan(0.32);
  });

  it("are a match for the bots, and the bots for them", () => {
    const people = mean(
      mixed.flatMap((m) => m.people),
      (t) => t.knockouts,
    );
    const bots = mean(
      mixed.flatMap((m) => m.bots),
      (t) => t.knockouts,
    );
    expect(people / bots).toBeGreaterThan(0.85);
    expect(people / bots).toBeLessThan(1.35);
  });
});
