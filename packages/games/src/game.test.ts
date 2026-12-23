import { existsSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { ASSET_USERS } from "./assetList.ts";
import { games } from "./index.ts";
import { sounds } from "./sound/index.ts";

// What the types cannot see: the files and lists a game has to be in.
describe.each(games.map((g) => [g.id, g] as const))("%s", (id, game) => {
  const file = (name: string) => new URL(`./${id}/${name}`, import.meta.url);

  it("has its config, README and manual", () => {
    expect(existsSync(file("config.ts"))).toBe(true);
    expect(existsSync(file("README.md"))).toBe(true);
    expect(game.manual.split("\n\n")).toHaveLength(3);
  });

  it("is in the sound and asset lists", () => {
    expect(sounds.map((s) => s.id)).toContain(id);
    expect(ASSET_USERS.map((g) => g.id)).toContain(id);
  });

  it("fills with bots up to a number it has seats for", () => {
    expect(game.config.fillTo).toBeGreaterThanOrEqual(game.minPlayers);
    expect(game.botPlayers(game.config.fillTo, [])).toHaveLength(game.config.fillTo);
  });
});
