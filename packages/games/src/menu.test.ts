import { describe, expect, it } from "vite-plus/test";
import { games } from "./index.ts";

describe.each(games)("$name on the library screen", ({ manual, box }) => {
  const panels = manual.split("\n\n").map((panel) => panel.split("\n"));

  it("has a manual of three panels: controls, the game, what things do", () => {
    expect(panels.map(([heading]) => heading)).toEqual(["Controls", "The game", "Things"]);
  });

  it("fits the leaflet on the TV, which cannot be scrolled from the couch", () => {
    for (const lines of panels) {
      expect(lines.length).toBeLessThanOrEqual(9);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(35);
      }
    }
  });

  it("is plain text", () => {
    expect(manual).not.toMatch(/[<>]/);
  });

  it("has a box for the shelf", () => {
    expect(box.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(box.art).toContain("gradient");
  });
});
