import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import type { GamePreview } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import type { Setting } from "./conditions.ts";
import { SETTINGS } from "./conditions.ts";
import { SumoMatch } from "./match.ts";
import { createRenderer } from "./render.ts";

const WRESTLERS = 6;
const NAMES: Record<Setting, string> = {
  sunset: "Sunset",
  lanterns: "Lanterns",
  snow: "Snow",
};

/** The platform and its surroundings, with bots wrestling on it. */
export const sumoPreview: GamePreview = {
  id: "sumo",
  name: "Sumo",
  choices: () => [
    {
      id: "setting",
      name: "Setting",
      options: SETTINGS.map((value) => ({ value, name: NAMES[value] })),
    },
    VIEW_CHOICE,
  ],
  create(container, { setting, view }) {
    const bots = botPlayers(WRESTLERS, []);
    const ids = bots.map((b) => b.id);
    const match = new SumoMatch(ids);
    const driveBots = createBots(match, ids);
    const free =
      view === VIEW.game
        ? undefined
        : createFreeCamera(container, {
            from: new Vector3(0, 13, 22),
            fov: 40,
            nearest: 2.5,
            farthest: 60,
          });
    const colors = Object.fromEntries(bots.map((b) => [b.id, b.color]));
    const place = SETTINGS.find((s) => s === setting) ?? SETTINGS[0];
    const renderer = createRenderer(container, match, colors, place, free !== undefined, free);
    return {
      update(dt) {
        driveBots(dt);
        match.update(dt);
        free?.update();
        renderer.update(match.takeEvents(), dt, dt);
        return match.phase !== "over";
      },
      dispose() {
        free?.dispose();
        renderer.dispose();
      },
    };
  },
};
