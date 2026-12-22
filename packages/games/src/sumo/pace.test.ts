import { describe, expect, it } from "vite-plus/test";
import { SumoMatch } from "./match.ts";
import { paceOf } from "./pace.ts";
import { SUMO, setMode } from "./sumo.ts";

function fighting(): SumoMatch {
  const match = new SumoMatch(["ana", "ben", "bot-1", "bot-2"], () => 0.5);
  match.update(SUMO.countdown + 0.1);
  expect(match.phase).toBe("fight");
  return match;
}
const out = (match: SumoMatch, ...ids: Array<string>) =>
  match.wrestlers.filter((w) => ids.includes(w.id)).forEach((w) => setMode(w, "out"));
const PEOPLE = ["ana", "ben"];

describe("paceOf", () => {
  it("is normal while a person fights", () => {
    const match = fighting();
    expect(paceOf(match, PEOPLE, Infinity)).toBe(1);
    out(match, "ana", "bot-1");
    expect(paceOf(match, PEOPLE, Infinity)).toBe(1);
  });

  it("is fast while only bots are left fighting", () => {
    const match = fighting();
    out(match, "ana", "ben");
    expect(paceOf(match, PEOPLE, Infinity)).toBe(2.5);
  });

  it("is slow for 0.7 s after the round's last knockout, then normal", () => {
    const match = fighting();
    out(match, "ana", "ben", "bot-1");
    match.phase = "roundEnd";
    expect(paceOf(match, PEOPLE, 0)).toBe(0.25);
    expect(paceOf(match, PEOPLE, 0.69)).toBe(0.25);
    expect(paceOf(match, PEOPLE, 0.7)).toBe(1);
  });

  it("is normal in the countdown and once the match is over", () => {
    const match = new SumoMatch(["ana", "bot-1"], () => 0.5);
    expect(paceOf(match, ["ana"], Infinity)).toBe(1);
    out(match, "ana");
    match.phase = "over";
    expect(paceOf(match, ["ana"], Infinity)).toBe(1);
  });
});
