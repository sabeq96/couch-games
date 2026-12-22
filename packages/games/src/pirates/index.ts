import type { GameDefinition, GameInstance } from "../types.ts";
import { NO_COLOR } from "../colors.ts";
import { createHud } from "./hud.ts";
import { PirateMatch } from "./match.ts";
import { createRenderer } from "./render.ts";
import { LAYOUT_IDS } from "./sea.ts";

const MAX_DT = 1 / 20; // s of real time; a stalled tab resumes without a huge step
const FILL_TO = 4; // ships

export const pirates: GameDefinition = {
  id: "pirates",
  name: "Cork Pirates",
  minPlayers: 1,
  maxPlayers: 6,
  controller: "stick-aim",
  create(ctx): GameInstance {
    const setting = LAYOUT_IDS[Math.floor(Math.random() * LAYOUT_IDS.length)];
    // They only sail in circles until there are bots.
    const spare = Array.from({ length: Math.max(0, FILL_TO - ctx.players.length) }, (_, i) => ({
      id: `bot-${i + 1}`,
      name: `Bot ${i + 1}`,
      color: NO_COLOR,
    }));
    const entrants = [...ctx.players, ...spare];
    const match = new PirateMatch(
      entrants.map((e) => e.id),
      setting,
    );
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colors = Object.fromEntries(entrants.map((e) => [e.id, e.color]));
    const renderer = createRenderer(ctx.container, match, colors, setting, calm);
    const hud = createHud(ctx.container, match, entrants, calm);

    /** The final order, with names for the bots. */
    const result = () => ({
      scores: match
        .result()
        .scores.map((s) => ({ ...s, name: spare.find((b) => b.id === s.playerId)?.name })),
    });

    let frame = 0;
    let last: number | null = null;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
      last = now;
      for (const { id } of spare) {
        match.input(id, { stick: { x: Math.cos(match.time) / 2, y: Math.sin(match.time) / 2 } });
      }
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
