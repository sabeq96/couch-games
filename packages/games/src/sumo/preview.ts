import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import type { GamePreview, PreviewScene } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { whenLoaded } from "../stl.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import type { Picked } from "../preview.ts";
import { createRenderer } from "./render.ts";

const WRESTLERS = 6;

/** The match itself, once the models are there. */
function start(container: HTMLElement, picked: Picked): PreviewScene {
  const bots = botPlayers(WRESTLERS, []);
  const ids = bots.map((b) => b.id);
  const match = new SumoMatch(ids);
  const driveBots = createBots(match, ids);
  const free =
    picked.view === VIEW.game
      ? undefined
      : createFreeCamera(container, {
          from: new Vector3(0, 13, 22),
          fov: 40,
          nearest: 2.5,
          farthest: 60,
        });
  const colors = Object.fromEntries(bots.map((b) => [b.id, b.color]));
  const conditions = conditionsOf(picked);
  const renderer = createRenderer(container, match, colors, conditions, free !== undefined, free);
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
}

/** The pizza in its kitchen, with bots wrestling on it. */
export const sumoPreview: GamePreview = {
  id: "sumo",
  name: "Sumo",
  choices: () => [...CONDITION_CHOICES, VIEW_CHOICE],
  create(container, picked) {
    const scene = whenLoaded(MODELS.load(), () => start(container, picked));
    return {
      update: (dt) => scene.made?.update(dt) ?? true,
      dispose: () => scene.stop((made) => made.dispose()),
    };
  },
};
