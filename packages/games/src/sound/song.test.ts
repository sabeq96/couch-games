import { describe, expect, test } from "vite-plus/test";
import { sounds } from "./index.ts";
import { BAR, chordAt, eventsOf, songLength } from "./song.ts";

describe.each(sounds)("$name's song", ({ song }) => {
  const end = song.sections.length * 8 * BAR;

  test.each(["A", "B"] as const)("part %s is eight bars of eight eighths", (part) => {
    expect(song[part].chords).toHaveLength(8);
    const bars = song[part].lead.split("|").map((b) => b.trim().split(/\s+/));
    expect(bars.map((b) => b.length)).toEqual(Array.from({ length: 8 }, () => 8));
  });

  test("every note is a real one inside the loop", () => {
    for (const e of eventsOf(song)) {
      expect(e.t).toBeGreaterThanOrEqual(0);
      expect(e.t).toBeLessThan(end);
      expect(e.d).toBeGreaterThan(0);
      if (e.n) {
        expect(e.n).toMatch(/^[A-G][#b]?\d$/);
      }
    }
  });

  test("a voice that plays one note at a time never gets two at once", () => {
    const seen = new Set<string>();
    for (const e of eventsOf(song).filter((x) => x.v !== "keys" && x.v !== "bells")) {
      expect(seen).not.toContain(`${e.v} ${e.t}`);
      seen.add(`${e.v} ${e.t}`);
    }
  });

  test("there are always notes to bounce in tune with, also after it loops", () => {
    for (let t = 0; t < end * 2; t += BAR / 4) {
      expect(chordAt(song, t).length).toBeGreaterThanOrEqual(3);
    }
    expect(chordAt(song, end)).toEqual(chordAt(song, 0));
  });

  test("lasts about a minute or two", () => {
    expect(songLength(song)).toBeGreaterThan(45);
    expect(songLength(song)).toBeLessThan(120);
  });
});
