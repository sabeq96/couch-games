import { PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { PLAYER_COLORS } from "../colors.ts";
import type { Actors } from "./actors.ts";
import { createActors } from "./actors.ts";
import type { Conditions } from "./conditions.ts";
import { SETTINGS } from "./conditions.ts";
import { Race } from "./race.ts";
import { groundHeight } from "./terrain.ts";
import { pointAt } from "./track.ts";
import { WEATHER_LAYER } from "./weather.ts";
import type { World } from "./world.ts";
import { buildWorld } from "./world.ts";

const SPEED = 30; // m/s
const FAST = 4; // times SPEED with Shift held
const LOOK = 0.004; // rad per pixel dragged
const MIN_HEIGHT = 0.5; // m above the ground
const MAX_DT = 1 / 20; // s

const CHOICES = {
  setting: SETTINGS,
  time: ["day", "night"],
  weather: ["clear", "overcast", "wet"],
} as const;

/** Development only: flies a free camera around the kart track, with karts waiting on the grid. */
export function startKartPreview(container: HTMLElement): void {
  container.style.cssText = "position:fixed;inset:0;overflow:hidden";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;cursor:grab;touch-action:none";
  const panel = document.createElement("div");
  panel.style.cssText =
    "position:absolute;top:12px;left:12px;display:flex;gap:12px;align-items:center;" +
    "padding:8px 12px;border-radius:8px;background:#000a;color:#fff;font:14px sans-serif";
  container.append(canvas, panel);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const race = new Race(["a", "b", "c", "d"]);
  const conditions: Conditions = { setting: "meadow", time: "day", weather: "clear" };
  let world: World;
  let actors: Actors;
  const build = () => {
    world = buildWorld(scene, conditions);
    actors = createActors(scene, race, [...PLAYER_COLORS], conditions.time);
  };
  build();

  const choose = <K extends keyof Conditions>(key: K, options: ReadonlyArray<Conditions[K]>) => {
    const select = document.createElement("select");
    select.setAttribute("aria-label", key);
    select.style.cssText = "background:#222;color:#fff;padding:4px";
    select.append(...options.map((o) => new Option(o)));
    select.addEventListener("change", () => {
      conditions[key] = options[select.selectedIndex];
      select.blur(); // so the movement keys don't change the selection
      world.dispose();
      actors.dispose();
      build();
    });
    panel.append(select);
  };
  choose("setting", CHOICES.setting);
  choose("time", CHOICES.time);
  choose("weather", CHOICES.weather);
  const back = document.createElement("a");
  back.href = location.pathname;
  back.textContent = "Back";
  back.style.textDecoration = "underline";
  panel.append("Drag: look · WASD: move · E/Q: up/down · Shift: fast", back);

  // Starts behind the grid, looking down the start straight.
  const camera = new PerspectiveCamera(70, 1, 0.5, 900);
  camera.layers.enable(WEATHER_LAYER);
  camera.rotation.order = "YXZ";
  const start = pointAt(-25);
  camera.position.set(start.pos.x, 6, start.pos.y);
  camera.rotation.set(-0.1, -start.heading - Math.PI / 2, 0);

  canvas.addEventListener("pointerdown", (e) => canvas.setPointerCapture(e.pointerId));
  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons === 0) {
      return;
    }
    camera.rotation.y += e.movementX * LOOK;
    const pitch = camera.rotation.x + e.movementY * LOOK;
    camera.rotation.x = Math.max(-1.5, Math.min(1.5, pitch));
  });

  // By key position, so WASD works on any keyboard layout.
  const held = new Set<string>();
  addEventListener("keydown", (e) => held.add(e.code));
  addEventListener("keyup", (e) => held.delete(e.code));
  addEventListener("blur", () => held.clear());
  const axis = (plus: string, minus: string) => Number(held.has(plus)) - Number(held.has(minus));

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(container);
  resize();

  const move = new Vector3();
  let last: number | null = null;
  renderer.setAnimationLoop((now: number) => {
    const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    const fast = held.has("ShiftLeft") || held.has("ShiftRight");
    move.set(axis("KeyD", "KeyA"), 0, axis("KeyS", "KeyW")).applyQuaternion(camera.quaternion);
    move.y += axis("KeyE", "KeyQ");
    camera.position.addScaledVector(move, SPEED * (fast ? FAST : 1) * dt);
    const { x, y, z } = camera.position;
    camera.position.y = Math.max(y, groundHeight(x, z) + MIN_HEIGHT);
    world.update(dt);
    actors.sync(dt);
    renderer.render(scene, camera);
  });
}
