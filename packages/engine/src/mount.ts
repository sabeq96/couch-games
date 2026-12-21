import { Scene, WebGLRenderer } from "three";
import type { Object3D, PerspectiveCamera } from "three";
import { withBuiltins } from "./builtins.ts";
import { initPhysics } from "./collider.ts";
import type { InputOptions } from "./input.ts";
import { listenKeyboard } from "./keyboard.ts";
import { checkScripts, readScene } from "./scene.ts";
import type { ScriptRegistry } from "./script.ts";
import { World } from "./world.ts";
import type { System } from "./world.ts";

export interface MountOptions {
  /** The scene as Three.js JSON (the format of a JSON import). */
  scene: unknown;
  scripts: ScriptRegistry;
  systems: Array<System>;
  input?: InputOptions;
  services?: ReadonlyArray<object>;
  /** Sends the window's key events as `"keyboard"` messages. */
  keyboard?: boolean;
  /** Longest frame `dt` in seconds; a stalled tab resumes without a huge step. Default `1 / 30`. */
  maxDt?: number;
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

export interface Mounted {
  stop(): void;
  /** Feeds a source's message to the game. Dropped before the game has started and after `stop()`. */
  send(source: string, message: unknown): void;
}

/**
 * Runs a scene in `container`: the shell owns the canvas, renderer, resize, frame loop, input
 * routing and teardown. Throws for a scene that is not Three.js JSON, or that names an unknown
 * script or param. The game starts once Rapier is ready; `stop()` before then means it never starts.
 */
export function mount(container: HTMLElement, opts: MountOptions): Mounted {
  return mountWith(container, opts, () => new WebGLRenderer({ antialias: true }));
}

/** Engine-internal (not exported by the package): `mount` with the renderer swappable for tests. */
export function mountWith(
  container: HTMLElement,
  opts: MountOptions,
  createRenderer: () => WebGLRenderer,
): Mounted {
  // Neither needs Rapier, so a scene that doesn't fit its scripts throws from `mount` itself.
  checkScripts(readScene(opts.scene), withBuiltins(opts.scripts));
  let running: Mounted | undefined;
  let stopped = false;
  void initPhysics()
    .then(() => {
      if (!stopped) {
        running = start(container, opts, createRenderer);
      }
    })
    .catch((error: unknown) => console.error("The game did not start:", error));
  return {
    send(source, message) {
      running?.send(source, message);
    },
    stop() {
      stopped = true;
      running?.stop();
      running = undefined;
    },
  };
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

function start(
  container: HTMLElement,
  opts: MountOptions,
  createRenderer: () => WebGLRenderer,
): Mounted {
  const maxDt = opts.maxDt ?? 1 / 30;
  // Rapier is up, so the world can be built at once.
  const world = new World({
    scene: opts.scene,
    scripts: opts.scripts,
    systems: opts.systems,
    input: opts.input,
    services: opts.services,
    container,
    maxStep: opts.maxStep,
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

  const send = (source: string, message: unknown) => world.send(source, message);
  const bindings = opts.input?.bindings ?? [];
  const unlisten = opts.keyboard
    ? listenKeyboard(
        window,
        (message) => send("keyboard", message),
        (key) =>
          bindings.some(
            (binding) => binding.source === "keyboard" && binding.takes?.(key) === true,
          ),
      )
    : undefined;

  let frame = 0;
  let last: number | null = null;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min((now - last) / 1000, maxDt);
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
    send,
    stop() {
      unlisten?.();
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
