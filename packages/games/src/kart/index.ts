import { Scene } from "three";
import type { PerspectiveCamera } from "three";
import type { GameDefinition, GameInstance } from "../types.ts";
import { createActors } from "./actors.ts";
import { botPlayers, createBots } from "./bots.ts";
import { pickConditions } from "./conditions.ts";
import { createEffects } from "./effects.ts";
import { createHud } from "./hud.ts";
import { placeLabels } from "./labels.ts";
import type { View } from "./picture.ts";
import { createPicture } from "./picture.ts";
import { RACE, Race } from "./race.ts";
import { createSkids } from "./skids.ts";
import type { Rect, ViewLayout } from "./views.ts";
import { ChaseCamera, createOverviewCamera, viewRects } from "./views.ts";
import { buildWorld } from "./world.ts";

const MAX_DT = 1 / 20; // s; a stalled tab resumes without a huge step
const END_DELAY = 2000; // ms the finished race stays visible

export const kart: GameDefinition = {
  id: "kart",
  name: "Kart",
  minPlayers: 1,
  maxPlayers: 4,
  controller: "tilt-abx",
  create(ctx): GameInstance {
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
    const conditions = pickConditions(Math.random);
    const scene = new Scene();
    const picture = createPicture(ctx.container, scene);
    const world = buildWorld(scene, conditions);
    const actors = createActors(
      scene,
      race,
      entrants.map((p) => p.color),
      conditions.time,
      world.air,
    );
    const effects = createEffects(scene, race, conditions, world.air);
    const skids = createSkids(scene, race);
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
      const poses = actors.sync(dt);
      effects.update(events, poses, dt);
      skids.update(poses.map((p) => p.lift));
      world.update(dt);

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
        actors.dispose();
        effects.dispose();
        skids.dispose();
        hud.dispose();
        world.dispose();
        picture.dispose();
      },
    };
  },
};

function setAspect(camera: PerspectiveCamera, rect: Rect): void {
  camera.aspect = rect.w / Math.max(1, rect.h);
  camera.updateProjectionMatrix();
}
