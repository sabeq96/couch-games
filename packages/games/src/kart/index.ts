import { whenLoaded } from "../stl.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { botPlayers, createBots } from "./bots.ts";
import { pickConditions } from "./conditions.ts";
import { createHud } from "./hud.ts";
import { menu } from "./menu.ts";
import { placeLabels } from "./labels.ts";
import { MODELS } from "./models.ts";
import type { View } from "./picture.ts";
import { RACE, Race } from "./race.ts";
import { createRaceScene } from "./raceScene.ts";
import type { ViewLayout } from "./views.ts";
import { ChaseCamera, createOverviewCamera, setAspect, viewRects } from "./views.ts";

const MAX_DT = 1 / 20; // s; a stalled tab resumes without a huge step
const END_DELAY = 2000; // ms the finished race stays visible

/** The race itself, once the models are there. */
function start(ctx: GameContext): GameInstance {
  const bots = botPlayers(
    Math.max(0, RACE.karts - ctx.players.length),
    ctx.players.map((p) => p.color),
  );
  const entrants = [...ctx.players, ...bots];
  const botIds = bots.map((b) => b.id);
  const race = new Race(
    ctx.players.map((p) => p.id),
    Math.random,
    botIds,
  );
  const driveBots = createBots(race, botIds);
  const drawn = createRaceScene(
    ctx.container,
    race,
    entrants.map((p) => p.color),
    pickConditions(Math.random),
  );
  const { picture, world } = drawn;
  const chases = race.players.map(() => new ChaseCamera());
  const overview = createOverviewCamera();
  const hud = createHud(ctx.container, entrants, race);

  let layout: ViewLayout = { karts: [], overview: null };
  const resize = () => {
    const w = ctx.container.clientWidth;
    const h = ctx.container.clientHeight;
    picture.resize(w, h);
    layout = viewRects(race.players.length, w, h);
    layout.karts.forEach((r, i) => setAspect(chases[i].camera, r));
    if (layout.overview) {
      setAspect(overview, layout.overview);
    }
    hud.layout(layout.karts, layout.overview);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(ctx.container);
  resize();

  /** Every view on the screen, in the order it is drawn. */
  const views = (): Array<View> => {
    const list: Array<View> = layout.karts.map((rect, i) => {
      const { camera } = chases[i];
      return { camera, rect, before: () => world.aim(camera.position) };
    });
    if (layout.overview) {
      list.push({ camera: overview, rect: layout.overview, before: () => world.aim(null) });
    }
    return list;
  };
  picture.prepare(chases[0].camera);

  /** The finishing order, with names for the bots. */
  const result = () => ({
    scores: race
      .result()
      .scores.map((s) => ({ ...s, name: bots.find((b) => b.id === s.playerId)?.name })),
  });

  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let last: number | null = null;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;

    driveBots(dt);
    race.update(dt);
    const events = race.takeEvents();
    hud.update(events, dt);
    if (events.some((e) => e.type === "end") && endTimer === undefined) {
      endTimer = setTimeout(() => ctx.end(result()), END_DELAY);
    }
    const poses = drawn.update(events, dt);

    race.players.forEach((k, i) => {
      chases[i].follow(k.pos, k.heading, dt, poses[i].lift);
      hud.label(i, placeLabels(chases[i].camera, k.id, race, poses));
    });
    picture.draw(views());
  };
  frame = requestAnimationFrame(loop);

  return {
    input(playerId, data) {
      race.input(playerId, data);
    },
    stop() {
      cancelAnimationFrame(frame);
      clearTimeout(endTimer);
      observer.disconnect();
      hud.dispose();
      drawn.dispose();
    },
  };
}

export const kart: GameDefinition = {
  id: "kart",
  name: "Kart",
  minPlayers: 1,
  maxPlayers: 4,
  controller: "tilt-abx",
  ...menu,
  create(ctx): GameInstance {
    const game = whenLoaded(MODELS.load(), () => start(ctx));
    return {
      input(playerId, data) {
        game.made?.input(playerId, data);
      },
      stop() {
        game.stop((made) => made.stop());
      },
    };
  },
};
