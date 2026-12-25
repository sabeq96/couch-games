import { describe, expect, it } from "vite-plus/test";
import { CASUAL, CLUMSY } from "./human.ts";
import { playtest } from "./playtest.ts";

// How hard the game is for people who have hardly played it. When one of these fails, the game has become
// harder, or so easy that nothing is earned any more: look at `config.ts`, not at the people.

describe.each([
  { who: "casual", skill: CASUAL, soft: 0.9, hits: 0.65 },
  { who: "clumsy", skill: CLUMSY, soft: 0.8, hits: 0.42 },
])("four $who people", ({ skill, soft, hits }) => {
  const r = playtest("hhhh", 30, { skill, oneButton: 0.5 });

  it("get to the ball, unless it was spiked", () => {
    expect(r.softTouched).toBeGreaterThan(soft);
  });

  it("can answer a spike or a block, but not always", () => {
    expect(r.hardTouched).toBeGreaterThan(0.4);
    expect(r.hardTouched).toBeLessThan(0.75);
  });

  it("mostly play three touches once they have the ball", () => {
    expect(r.threeOnceTouched).toBeGreaterThan(0.55);
  });

  it("hit the ball when they jump and press A", () => {
    expect(r.swingsHit).toBeGreaterThan(hits);
  });

  it("see power and perfect spikes and perfect receives in a match, but not only those", () => {
    expect(r.power).toBeGreaterThan(1.5);
    expect(r.perfect).toBeGreaterThan(1.5);
    expect(r.receivesPerfect).toBeGreaterThan(0.35);
    expect(r.receivesPerfect).toBeLessThan(0.75);
    expect(r.strong).toBeLessThan(0.85);
  });

  it("finish a match in about 3 to 5 minutes", () => {
    expect(r.ended).toBe(1);
    expect(r.minutes).toBeGreaterThan(2.8);
    expect(r.minutes).toBeLessThan(5);
  });
});

describe("two casual people against two bots", () => {
  it("win about half of the matches", () => {
    const { firstWins } = playtest("hbhb", 60, { oneButton: 0.5 });
    expect(firstWins).toBeGreaterThan(0.4);
    expect(firstWins).toBeLessThan(0.75);
  }, 60_000);
});
