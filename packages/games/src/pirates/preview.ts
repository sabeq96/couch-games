import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import type { GamePreview } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { PirateMatch } from "./match.ts";
import { createRenderer } from "./render.ts";

const SHIPS = 6;
const AIR = [
  { value: "clear", name: "Clear" },
  { value: "steamy", name: "Steamy" },
];

/** The sea and its surroundings, with bots fighting over the chests. */
export const piratesPreview: GamePreview = {
  id: "pirates",
  name: "Cork Pirates",
  choices: () => [
    CONDITION_CHOICES[0],
    { id: "weather", name: "Weather", options: AIR },
    VIEW_CHOICE,
  ],
  create(container, picked) {
    const { view, weather } = picked;
    const bathroom = { time: conditionsOf(picked).time, steam: weather === "steamy" };
    const bots = botPlayers(SHIPS, []);
    const ids = bots.map((b) => b.id);
    const match = new PirateMatch(ids);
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
    const renderer = createRenderer(container, match, colors, bathroom, free !== undefined, free);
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
