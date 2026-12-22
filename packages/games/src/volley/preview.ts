import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import type { GamePreview, Picked, PreviewScene } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { whenLoaded } from "../stl.ts";
import { botPlayers, createBots } from "./bots.ts";
import { VolleyMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { createPacer } from "./pace.ts";
import { createRenderer } from "./render.ts";

/** The match itself, once the models are there. */
function start(container: HTMLElement, picked: Picked): PreviewScene {
  const bots = botPlayers(4, []);
  const ids = bots.map((b) => b.id);
  const match = new VolleyMatch(ids);
  const driveBots = createBots(match, ids);
  const free =
    picked.view === VIEW.game
      ? undefined
      : createFreeCamera(container, {
          from: new Vector3(0, 10, 18),
          fov: 40,
          nearest: 3,
          farthest: 60,
        });
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = createRenderer(
    container,
    match,
    Object.fromEntries(bots.map((b) => [b.id, b.color])),
    conditionsOf(picked),
    free,
    Object.fromEntries(bots.map((b) => [b.id, b.name])),
  );
  const pace = createPacer(match, calm);
  return {
    update(real) {
      const dt = pace(real);
      driveBots(dt);
      match.update(dt);
      free?.update();
      renderer.update(match.takeEvents(), dt);
      return match.phase !== "over";
    },
    dispose() {
      free?.dispose();
      renderer.dispose();
    },
  };
}

/** The sandbox with four bots playing in it. */
export const volleyPreview: GamePreview = {
  id: "volley",
  name: "Beach Volley",
  choices: () => [...CONDITION_CHOICES, VIEW_CHOICE],
  create(container, picked) {
    const scene = whenLoaded(MODELS.load(), () => start(container, picked));
    return {
      update: (dt) => scene.made?.update(dt) ?? true,
      dispose: () => scene.stop((made) => made.dispose()),
    };
  },
};
