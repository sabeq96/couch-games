import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import type { GamePreview, PreviewScene } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { whenLoaded } from "../stl.ts";
import { TIMES, WEATHERS } from "../yard/conditions.ts";
import type { Time, Weather } from "../yard/conditions.ts";
import { botPlayers, createBots } from "./bots.ts";
import { SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import type { Picked } from "../preview.ts";
import { createRenderer } from "./render.ts";

const WRESTLERS = 6;
const TIME_NAMES: Record<Time, string> = { day: "Day", evening: "Evening", night: "Night" };
const WEATHER_NAMES: Record<Weather, string> = {
  clear: "Clear",
  overcast: "Overcast",
  rain: "Rain",
  snow: "Snow",
};

/** The match itself, once the models are there. */
function start(container: HTMLElement, { time, weather, view }: Picked): PreviewScene {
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
  const conditions = {
    time: TIMES.find((t) => t === time) ?? TIMES[0],
    weather: WEATHERS.find((w) => w === weather) ?? WEATHERS[0],
  };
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

/** The pizza and the yard round it, with bots wrestling on it. */
export const sumoPreview: GamePreview = {
  id: "sumo",
  name: "Sumo",
  choices: () => [
    {
      id: "time",
      name: "Time",
      options: TIMES.map((value) => ({ value, name: TIME_NAMES[value] })),
    },
    {
      id: "weather",
      name: "Weather",
      options: WEATHERS.map((value) => ({ value, name: WEATHER_NAMES[value] })),
    },
    VIEW_CHOICE,
  ],
  create(container, picked) {
    const scene = whenLoaded(MODELS.load(), () => start(container, picked));
    return {
      update: (dt) => scene.made?.update(dt) ?? true,
      dispose: () => scene.stop((made) => made.dispose()),
    };
  },
};
