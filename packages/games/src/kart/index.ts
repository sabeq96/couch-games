import { Vector3 } from "three";
import { defineGame } from "../game.ts";
import type { Match, Stage } from "../game.ts";
import { pickConditions } from "../home/conditions.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { config } from "./config.ts";
import { cueOf } from "./cues.ts";
import { createHud } from "./hud.ts";
import { menu } from "./menu.ts";
import { placeLabels } from "./labels.ts";
import { MODELS } from "./models.ts";
import type { View } from "./picture.ts";
import { Race } from "./race.ts";
import { createRaceScene } from "./raceScene.ts";
import { WEATHER_LAYER } from "./sky.ts";
import { TRACK_BOUNDS } from "./track.ts";
import type { ViewLayout } from "./views.ts";
import { ChaseCamera, createOverviewCamera, setAspect, viewRects } from "./views.ts";

const END_DELAY = 2; // s the finished race stays visible
/** m up from which the haze, rain and near grass would only be in the way of a free camera. */
const HIGH = 60;

function createMatch({
  container,
  entrants,
  botIds,
  picked,
  camera,
  hud: shown,
  play,
}: Stage): Match {
  const people = entrants.filter((e) => !botIds.includes(e.id));
  // With bots only, the first one counts as the player, who the others race against.
  const players = (people.length > 0 ? people : entrants.slice(0, 1)).map((e) => e.id);
  const race = new Race(
    players,
    Math.random,
    entrants.map((e) => e.id).filter((id) => !players.includes(id)),
  );
  const driveBots = createBots(race, botIds);
  const drawn = createRaceScene(
    container,
    race,
    entrants.map((e) => e.color),
    picked ? conditionsOf(picked) : pickConditions(Math.random),
  );
  const { picture, world } = drawn;
  const chases = race.players.map(() => new ChaseCamera());
  const overview = createOverviewCamera();
  const hud = shown ? createHud(container, entrants, race) : null;
  const free = camera?.camera;

  let layout: ViewLayout = { karts: [], overview: null };
  let whole = { x: 0, y: 0, w: 1, h: 1 };
  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    picture.resize(w, h);
    whole = { x: 0, y: 0, w, h };
    layout = viewRects(race.players.length, w, h);
    layout.karts.forEach((r, i) => setAspect(chases[i].camera, r));
    if (layout.overview) {
      setAspect(overview, layout.overview);
    }
    if (free) {
      setAspect(free, whole);
    }
    hud?.layout(layout.karts, layout.overview);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  /** Every view on the screen, in the order it is drawn. */
  const views = (): Array<View> => {
    if (free) {
      const high = free.position.y > HIGH;
      if (high) {
        free.layers.disable(WEATHER_LAYER);
      } else {
        free.layers.enable(WEATHER_LAYER);
      }
      return [{ camera: free, rect: whole, before: () => world.aim(high ? null : free.position) }];
    }
    const list: Array<View> = layout.karts.map((rect, i) => {
      const { camera: chase } = chases[i];
      return {
        camera: chase,
        rect,
        before() {
          world.aim(chase.position);
          drawn.clear(chase.position);
        },
      };
    });
    if (layout.overview) {
      list.push({
        camera: overview,
        rect: layout.overview,
        before() {
          world.aim(null);
          drawn.clear(null);
        },
      });
    }
    return list;
  };
  free?.layers.enable(WEATHER_LAYER);
  picture.prepare(free ?? chases[0].camera);

  let sinceEnd: number | null = null;
  /** Which players were drifting and boosting in the last frame, to hear each start. */
  let before = race.players.map(() => ({ drift: false, boost: false }));

  return {
    input: (playerId, data) => race.input(playerId, data),
    update(dt) {
      driveBots(dt);
      race.update(dt);
      const events = race.takeEvents();
      hud?.update(events, dt);
      for (const e of events) {
        play(cueOf(e, race));
      }
      const doing = race.players.map((k) => ({ drift: k.drift !== 0, boost: k.boost > 0 }));
      for (const what of ["drift", "boost"] as const) {
        if (doing.some((d, i) => d[what] && !before[i][what])) {
          play(what);
        }
      }
      before = doing;
      const poses = drawn.update(events, dt);
      race.players.forEach((k, i) => {
        chases[i].follow(k, dt, poses[i].lift);
        hud?.label(i, placeLabels(chases[i].camera, k.id, race, poses));
      });
      picture.draw(views());
      if (sinceEnd !== null) {
        sinceEnd += dt;
      } else if (events.some((e) => e.type === "end")) {
        sinceEnd = 0;
      }
      return sinceEnd === null || sinceEnd < END_DELAY;
    },
    result: () => race.result(),
    dispose() {
      observer.disconnect();
      hud?.dispose();
      drawn.dispose();
    },
  };
}

const bounds = TRACK_BOUNDS;
const middle = new Vector3((bounds.minX + bounds.maxX) / 2, 0, (bounds.minY + bounds.maxY) / 2);
const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);

export const kart = defineGame({
  id: "kart",
  name: "Kart",
  minPlayers: 1,
  maxPlayers: 4,
  controller: "stick-abx",
  ...menu,
  config,
  load: () => MODELS.load(),
  botPlayers,
  choices: CONDITION_CHOICES,
  view: {
    from: middle.clone().add(new Vector3(0, span * 0.5, span * 0.65)),
    to: middle,
    fov: 50,
    nearest: 3,
    farthest: span * 1.5,
  },
  createMatch,
});
