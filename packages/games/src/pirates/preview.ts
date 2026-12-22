import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import type { GamePreview } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { PirateMatch } from "./match.ts";
import { createRenderer } from "./render.ts";
import { LAYOUT_IDS } from "./sea.ts";
import type { LayoutId } from "./sea.ts";

const SHIPS = 6;
const NAMES: Record<LayoutId, string> = { bath: "Bath", tropic: "Tropic", arctic: "Arctic" };

/** The sea and its surroundings, with bots fighting over the chests. */
export const piratesPreview: GamePreview = {
  id: "pirates",
  name: "Cork Pirates",
  choices: () => [
    {
      id: "setting",
      name: "Setting",
      options: LAYOUT_IDS.map((value) => ({ value, name: NAMES[value] })),
    },
    VIEW_CHOICE,
  ],
  create(container, { setting, view }) {
    const bots = botPlayers(SHIPS, []);
    const ids = bots.map((b) => b.id);
    const place = LAYOUT_IDS.find((s) => s === setting) ?? LAYOUT_IDS[0];
    const match = new PirateMatch(ids, place);
    const driveBots = createBots(match, ids);
    const free =
      view === VIEW.game
        ? undefined
        : createFreeCamera(container, {
            from: new Vector3(0, 26, 34),
            fov: 40,
            nearest: 3,
            farthest: 90,
          });
    const colors = Object.fromEntries(bots.map((b) => [b.id, b.color]));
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
