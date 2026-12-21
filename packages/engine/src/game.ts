import { Scene, WebGLRenderer } from "three";
import type { Object3D, PerspectiveCamera } from "three";
import { withBuiltins } from "./builtins.ts";
import type { ControllerLayout, GameContext, GameDefinition, GameInstance } from "./contract.ts";
import { checkScripts, readScene } from "./scene.ts";
import type { SceneJson } from "./scene.ts";
import type { ScriptRegistry } from "./script.ts";
import { initPhysics } from "./collider.ts";
import { World } from "./world.ts";
import type { System } from "./world.ts";

export interface SceneGameOptions {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  controller: ControllerLayout;
  /** The scene as imported from JSON (Three.js's format); `defineSceneGame` checks it. */
  scene: unknown;
  scripts: ScriptRegistry;
  systems: Array<System>;
  /** Longest frame `dt` in seconds; a stalled tab resumes without a huge step. */
  maxDt: number;
  /** Longest system substep in seconds (see `WorldOptions.maxStep`). */
  maxStep?: number;
  /** Replaces the default `renderer.render(scene, camera)`, e.g. for post-processing. */
  render?: (ctx: RenderContext) => RenderHook;
}

export interface RenderContext {
  renderer: WebGLRenderer;
  /** Holds `world.root`. */
  scene: Scene;
  world: World;
  /** The first perspective camera in the scene. Throws if there is none. */
  camera: () => PerspectiveCamera;
}

export interface RenderHook {
  resize(width: number, height: number): void;
  render(dt: number): void;
  dispose(): void;
}

/** A game made of a scene, its scripts and systems, run by the engine's shell. */
export interface SceneGame extends GameDefinition {
  scene: SceneJson;
  scripts: ScriptRegistry;
  systems: Array<System>;
  /** Runs `scene` instead of the game's own; `create(ctx)` is `play(ctx, this.scene)`. */
  play(ctx: GameContext, scene: SceneJson): GameInstance;
}

/**
 * Wraps a scene, scripts and systems into a `GameDefinition`. The shell owns the canvas,
 * renderer, resize, frame loop, input routing and teardown. Throws for a scene that is not Three.js JSON. A scene naming an unknown script or param throws from `play` / `create`, so a bad scene file doesn't stop the editor from loading.
 */
export function defineSceneGame(opts: SceneGameOptions): SceneGame {
  return sceneGameWith(opts, () => new WebGLRenderer({ antialias: true }));
}

/** Engine-internal (not exported by the package): `defineSceneGame` with the renderer swappable for tests. */
export function sceneGameWith(
  opts: SceneGameOptions,
  createRenderer: () => WebGLRenderer,
): SceneGame {
  const { id, name, minPlayers, maxPlayers, controller, scripts, systems } = opts;
  readScene(opts.scene); // not Three.js JSON throws here; unknown scripts throw in `play`
  const game: SceneGame = {
    id,
    name,
    minPlayers,
    maxPlayers,
    controller,
    // `readScene` above accepted it, so it has an `object`.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    scene: opts.scene as SceneJson,
    scripts,
    systems,
    create: (ctx) => game.play(ctx, game.scene),
    play: (ctx, scene) => play(opts, createRenderer, ctx, scene),
  };
  return game;
}

function perspectiveCameras(root: Object3D): Array<PerspectiveCamera> {
  const out: Array<PerspectiveCamera> = [];
  root.traverse((node) => {
    if (node.type === "PerspectiveCamera") {
      // `type` names the class, so the node is one.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      out.push(node as PerspectiveCamera);
    }
  });
  return out;
}

/** Starts the game once Rapier is ready; `stop()` before then means it never starts. */
function play(
  opts: SceneGameOptions,
  createRenderer: () => WebGLRenderer,
  ctx: GameContext,
  sceneJson: SceneJson,
): GameInstance {
  // Neither needs Rapier, so a scene that doesn't fit its scripts throws from `play` itself.
  checkScripts(readScene(sceneJson), withBuiltins(opts.scripts));
  let running: GameInstance | undefined;
  let stopped = false;
  void initPhysics()
    .then(() => {
      if (!stopped) {
        running = start(opts, createRenderer, ctx, sceneJson);
      }
    })
    .catch((error: unknown) => console.error("The game did not start:", error));
  return {
    input(playerId, data) {
      running?.input(playerId, data);
    },
    stop() {
      stopped = true;
      running?.stop();
    },
  };
}

function start(
  opts: SceneGameOptions,
  createRenderer: () => WebGLRenderer,
  ctx: GameContext,
  sceneJson: SceneJson,
): GameInstance {
  const { container } = ctx;
  // Rapier is up, so the world can be built at once.
  const world = new World({
    scene: sceneJson,
    scripts: opts.scripts,
    systems: opts.systems,
    players: ctx.players,
    layout: opts.controller,
    container,
    maxStep: opts.maxStep,
    end: (result) => ctx.end(result),
  });

  const renderer = createRenderer();
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));

  const scene = new Scene();
  scene.add(world.root);
  const camera = () => {
    const [first] = perspectiveCameras(world.root);
    if (first === undefined) {
      throw new Error("no perspective camera in the scene");
    }
    return first;
  };
  const hook = opts.render?.({ renderer, scene, world, camera });

  const resize = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    for (const camera of perspectiveCameras(world.root)) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    hook?.resize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  let frame = 0;
  let last: number | null = null;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min((now - last) / 1000, opts.maxDt);
    last = now;
    world.step(dt);
    if (hook) {
      hook.render(dt);
    } else {
      renderer.render(scene, camera());
    }
  };
  frame = requestAnimationFrame(loop);

  return {
    input(playerId, data) {
      world.setInput(playerId, data);
    },
    stop() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      world.dispose();
      hook?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
