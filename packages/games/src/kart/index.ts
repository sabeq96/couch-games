import { PCFShadowMap, Scene, Vector3, WebGLRenderer } from "three";
import type { PerspectiveCamera } from "three";
import type { GameDefinition, GameInstance } from "../types.ts";
import { createActors } from "./actors.ts";
import { createBlasts } from "./blast.ts";
import { botPlayers, createBots } from "./bots.ts";
import { pickConditions } from "./conditions.ts";
import { createHud } from "./hud.ts";
import { placeLabels } from "./labels.ts";
import { RACE, Race } from "./race.ts";
import { groundHeight } from "./terrain.ts";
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
    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    ctx.container.append(canvas);

    const renderer = new WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    // One shadow pass per frame, shared by every view.
    renderer.shadowMap.autoUpdate = false;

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
    const world = buildWorld(scene, conditions);
    const blasts = createBlasts(scene);
    const actors = createActors(
      scene,
      race,
      entrants.map((p) => p.color),
      conditions.time,
    );
    const chases = race.players.map(() => new ChaseCamera());
    const overview = createOverviewCamera();
    const hud = createHud(ctx.container, entrants, race);

    let layout: ViewLayout = { karts: [], overview: null };
    let height = 0;
    const resize = () => {
      const w = ctx.container.clientWidth;
      height = ctx.container.clientHeight;
      renderer.setSize(w, height, false);
      layout = viewRects(race.players.length, w, height);
      layout.karts.forEach((r, i) => setAspect(chases[i].camera, r));
      if (layout.overview) {
        setAspect(overview, layout.overview);
      }
      hud.layout(layout.karts, layout.overview);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(ctx.container);
    resize();

    /** Draws `camera` into `rect` (top-left origin; WebGL's viewport origin is bottom-left). */
    const draw = (camera: PerspectiveCamera, rect: Rect) => {
      const y = height - rect.y - rect.h;
      renderer.setViewport(rect.x, y, rect.w, rect.h);
      renderer.setScissor(rect.x, y, rect.w, rect.h);
      renderer.render(scene, camera);
    };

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
      for (const e of events) {
        if (e.type === "hit" && e.by === "bomb") {
          const { pos } = race.karts.find((k) => k.id === e.kartId)!;
          blasts.add(new Vector3(pos.x, groundHeight(pos.x, pos.y) + 0.6, pos.y));
        }
      }
      blasts.update(dt);
      const poses = actors.sync(dt);
      world.update(dt);

      race.players.forEach((k, i) => {
        chases[i].follow(k.pos, k.heading, dt, poses[i].lift);
        hud.label(i, placeLabels(chases[i].camera, k.id, race, poses));
      });
      renderer.setScissorTest(true);
      renderer.shadowMap.needsUpdate = true;
      layout.karts.forEach((r, i) => draw(chases[i].camera, r));
      if (layout.overview) {
        // The overview looks from far above, beyond the fog: no fog for that view.
        const fog = scene.fog;
        scene.fog = null;
        draw(overview, layout.overview);
        scene.fog = fog;
      }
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
        blasts.dispose();
        hud.dispose();
        world.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      },
    };
  },
};

function setAspect(camera: PerspectiveCamera, rect: Rect): void {
  camera.aspect = rect.w / Math.max(1, rect.h);
  camera.updateProjectionMatrix();
}
