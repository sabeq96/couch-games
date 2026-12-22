import type { GameDefinition, GameInstance } from "../types.ts";
import { botPlayers, createBots } from "./bots.ts";
import { createHud } from "./hud.ts";
import { menu } from "./menu.ts";
import { PirateMatch } from "./match.ts";
import { createRenderer } from "./render.ts";
import { LAYOUT_IDS } from "./sea.ts";

const MAX_DT = 1 / 20; // s of real time; a stalled tab resumes without a huge step
const FILL_TO = 4; // ships; bots take the free places

export const pirates: GameDefinition = {
  id: "pirates",
  name: "Cork Pirates",
  minPlayers: 1,
  maxPlayers: 6,
  controller: "stick-aim",
  ...menu,
  create(ctx): GameInstance {
    const setting = LAYOUT_IDS[Math.floor(Math.random() * LAYOUT_IDS.length)];
    const bots = botPlayers(
      Math.max(0, FILL_TO - ctx.players.length),
      ctx.players.flatMap((p) => [p.color, p.name]),
    );
    const entrants = [...ctx.players, ...bots];
    const match = new PirateMatch(
      entrants.map((e) => e.id),
      setting,
    );
    const driveBots = createBots(
      match,
      bots.map((b) => b.id),
    );
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colors = Object.fromEntries(entrants.map((e) => [e.id, e.color]));
    const renderer = createRenderer(ctx.container, match, colors, setting, calm);
    const hud = createHud(ctx.container, match, entrants, calm);

    /** The final order, with names for the bots. */
    const result = () => ({
      scores: match
        .result()
        .scores.map((s) => ({ ...s, name: bots.find((b) => b.id === s.playerId)?.name })),
    });

    let frame = 0;
    let last: number | null = null;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
      last = now;
      driveBots(dt);
      match.update(dt);
      const events = match.takeEvents();
      renderer.update(events, dt, dt);
      hud.update(events, dt);
      if (events.some((e) => e.type === "end")) {
        cancelAnimationFrame(frame);
        ctx.end(result());
      }
    };
    frame = requestAnimationFrame(loop);

    return {
      input(playerId, data) {
        match.input(playerId, data);
      },
      stop() {
        cancelAnimationFrame(frame);
        hud.dispose();
        renderer.dispose();
      },
    };
  },
};
