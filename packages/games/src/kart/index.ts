import { PCFShadowMap, Scene, WebGLRenderer } from "three";
import type { PerspectiveCamera } from "three";
import type { GameDefinition, GameInstance } from "../types.ts";
import { createActors } from "./actors.ts";
import { createHud } from "./hud.ts";
import { kartPose } from "./pose.ts";
import { Race } from "./race.ts";
import { locate } from "./track.ts";
import type { Rect, ViewLayout } from "./views.ts";
import { ChaseCamera, createOverviewCamera, viewRects } from "./views.ts";
import type { TimeOfDay } from "./world.ts";
import { buildWorld } from "./world.ts";

const MAX_DT = 1 / 20; // s; a stalled tab resumes without a huge step
const END_DELAY = 2000; // ms the finished race stays visible

export const kart: GameDefinition = {
  id: "kart",
  name: "Kart",
  minPlayers: 2,
  maxPlayers: 4,
  controller: "kart",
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

    const race = new Race(ctx.players.map((p) => p.id));
    const time: TimeOfDay = Math.random() < 0.5 ? "day" : "night";
    const scene = new Scene();
    const world = buildWorld(scene, time);
    const actors = createActors(
      scene,
      race,
      ctx.players.map((p) => p.color),
      time,
    );
    const chases = race.karts.map(() => new ChaseCamera());
    const overview = createOverviewCamera();
    const hud = createHud(ctx.container, ctx.players, race);

    let layout: ViewLayout = { karts: [], overview: null };
    let height = 0;
    const resize = () => {
      const w = ctx.container.clientWidth;
      height = ctx.container.clientHeight;
      renderer.setSize(w, height, false);
      layout = viewRects(race.karts.length, w, height);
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

    let endTimer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let last: number | null = null;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
      last = now;

      race.update(dt);
      const events = race.takeEvents();
      hud.update(events, dt);
      if (events.some((e) => e.type === "end") && endTimer === undefined) {
        endTimer = setTimeout(() => ctx.end(race.result()), END_DELAY);
      }
      actors.sync(dt);
      world.update(dt);

      race.karts.forEach((k, i) =>
        chases[i].follow(k.pos, k.heading, dt, kartPose(k, locate(k.pos).along).lift),
      );
      renderer.setScissorTest(true);
      renderer.shadowMap.needsUpdate = true;
      layout.karts.forEach((r, i) => draw(chases[i].camera, r));
      if (layout.overview) {
        // The overview looks from far above, beyond the fog: clear it for that view only.
        const { near, far } = world.fog;
        world.fog.near = 1e4;
        world.fog.far = 2e4;
        draw(overview, layout.overview);
        world.fog.near = near;
        world.fog.far = far;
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
