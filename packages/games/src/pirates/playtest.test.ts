import { describe, expect, it } from "vite-plus/test";
import { CASUAL, CLUMSY, GOOD } from "./human.ts";
import { answer, playtest } from "./playtest.ts";

// What people at their first match can do. Run it after changing a number in `PIRATES` or `BOT`.

const DEG = Math.PI / 180;

describe("the answer to the stick", () => {
  it("is there in a third of a second, with hardly a slide", () => {
    const { time, slide } = answer(90 * DEG);
    expect(time).toBeLessThan(0.35);
    expect(slide).toBeLessThan(1);
    expect(slide).toBeGreaterThan(0.2);
  });

  it("is slower in a ram", () => {
    const { time } = answer(90 * DEG, true);
    expect(time).toBeGreaterThan(0.4);
    expect(time).toBeLessThan(0.7);
  });
});

describe("four people", () => {
  it.each([
    // Ships sink after a few hits, so some rams come when the ship is already gone.
    { name: "casual", skill: CASUAL, tap: 0.65, aim: 0.45, ram: 0.5 },
    { name: "clumsy", skill: CLUMSY, tap: 0.65, aim: 0.38, ram: 0.42 },
    { name: "good", skill: GOOD, tap: 0.65, aim: 0.45, ram: 0.6 },
  ])("hit what they are after when $name, and stay in control", ({ skill, tap, aim, ram }) => {
    const { taps, aimed, rams, stunned, bounces, length } = playtest(4, 0, skill, 5);
    expect(taps).toBeGreaterThan(tap);
    expect(taps).toBeLessThan(0.9);
    expect(aimed).toBeGreaterThan(aim);
    expect(rams).toBeGreaterThan(ram);
    expect(rams).toBeLessThan(0.9);
    expect(stunned).toBeLessThan(0.03);
    expect(bounces).toBeLessThan(6);
    expect(length).toBeGreaterThan(180);
    expect(length).toBeLessThan(330);
  });
});

it("gives two people a fair chance against two bots", () => {
  // Wins alone would need hundreds of matches to say anything.
  const { worth } = playtest(2, 2, CASUAL, 10);
  expect(worth).toBeGreaterThan(0.95);
  expect(worth).toBeLessThan(1.3);
});
