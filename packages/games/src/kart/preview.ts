import { Vector3 } from "three";
import { createFreeCamera } from "../freeCamera.ts";
import type { GamePreview, Picked, PreviewScene } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { whenLoaded } from "../stl.ts";
import { botPlayers, createBots } from "./bots.ts";
import type { Setting, TimeOfDay, Weather } from "./conditions.ts";
import { MODELS } from "./models.ts";
import { RACE, Race } from "./race.ts";
import { createRaceScene } from "./raceScene.ts";
import { TRACK_BOUNDS } from "./track.ts";
import { ChaseCamera, setAspect } from "./views.ts";
import { WEATHER_LAYER } from "./weather.ts";

/** m up from which the haze, rain and near grass would only be in the way. */
const HIGH = 60;

const SETTING_NAMES: Record<Setting, string> = {
  meadow: "Meadow",
  desert: "Desert",
  snow: "Snow",
  city: "City",
};
const TIME_NAMES: Record<TimeOfDay, string> = { day: "Day", night: "Night" };
const WEATHER_NAMES: Record<Weather, string> = { clear: "Clear", overcast: "Overcast", wet: "Wet" };

const isIn = <T extends string>(names: Record<T, string>, value: string): value is T =>
  value in names;
const optionsOf = (names: Record<string, string>) =>
  Object.entries(names).map(([value, name]) => ({ value, name }));

/** The race itself, once the models are there. */
function start(container: HTMLElement, { setting, time, weather, view }: Picked): PreviewScene {
  const karts = botPlayers(RACE.karts);
  const ids = karts.map((k) => k.id);
  // The first one counts as the player, who the others race against and the camera follows.
  const race = new Race(ids.slice(0, 1), Math.random, ids.slice(1));
  const driveBots = createBots(race, ids);
  const drawn = createRaceScene(
    container,
    race,
    karts.map((k) => k.color),
    {
      setting: isIn(SETTING_NAMES, setting) ? setting : "meadow",
      time: isIn(TIME_NAMES, time) ? time : "day",
      weather: isIn(WEATHER_NAMES, weather) ? weather : "clear",
    },
  );
  const { picture, world } = drawn;

  const b = TRACK_BOUNDS;
  const middle = new Vector3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const chase = new ChaseCamera();
  const free =
    view === VIEW.game
      ? null
      : createFreeCamera(container, {
          from: middle.clone().add(new Vector3(0, span * 0.5, span * 0.65)),
          to: middle,
          fov: 50,
          nearest: 3,
          farthest: span * 1.5,
        });
  const camera = free?.camera ?? chase.camera;

  let rect = { x: 0, y: 0, w: 1, h: 1 };
  const resize = () => {
    rect = { x: 0, y: 0, w: container.clientWidth, h: container.clientHeight };
    picture.resize(rect.w, rect.h);
    setAspect(camera, rect);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  camera.layers.enable(WEATHER_LAYER);
  picture.prepare(camera);

  return {
    update(dt) {
      driveBots(dt);
      race.update(dt);
      const poses = drawn.update(race.takeEvents(), dt);
      const [first] = race.players;
      chase.follow(first.pos, first.heading, dt, poses[0].lift);
      free?.update();
      const high = camera.position.y > HIGH;
      if (high) {
        camera.layers.disable(WEATHER_LAYER);
      } else {
        camera.layers.enable(WEATHER_LAYER);
      }
      picture.draw([{ camera, rect, before: () => world.aim(high ? null : camera.position) }]);
      return race.phase !== "done";
    },
    dispose() {
      observer.disconnect();
      free?.dispose();
      drawn.dispose();
    },
  };
}

/** The whole track with a full grid of bots racing on it. */
export const kartPreview: GamePreview = {
  id: "kart",
  name: "Kart",
  choices: ({ setting }) => [
    { id: "setting", name: "Setting", options: optionsOf(SETTING_NAMES) },
    { id: "time", name: "Time", options: optionsOf(TIME_NAMES) },
    {
      id: "weather",
      name: "Weather",
      // It never rains in the desert.
      options: optionsOf(WEATHER_NAMES).filter((o) => setting !== "desert" || o.value !== "wet"),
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
