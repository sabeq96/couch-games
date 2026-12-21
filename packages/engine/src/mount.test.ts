import { PerspectiveCamera, Scene } from "three";
import type { WebGLRenderer, Object3D } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { initPhysics } from "./collider.ts";
import { mountWith } from "./mount.ts";
import type { MountOptions, RenderContext } from "./mount.ts";
import { Script } from "./script.ts";
import { sceneOf } from "./testScene.ts";
import type { World } from "./world.ts";

const MAX_DT = 1 / 30;

const dts: Array<number> = [];

class Probe extends Script {
  update(dt: number) {
    dts.push(dt);
  }
}

const scene = sceneOf([
  { name: "Probe", scripts: [{ type: "Probe" }] },
  { name: "Camera", object: new PerspectiveCamera(), position: [0, 5, 0] },
]);

// --- Fakes for the browser: frames, resize, renderer and container ---

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let observers: Array<{ callback: () => void; disconnect: ReturnType<typeof vi.fn> }>;

beforeEach(() => {
  dts.length = 0;
  frames = new Map();
  nextFrame = 1;
  observers = [];
  vi.stubGlobal("devicePixelRatio", 2);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.set(nextFrame, cb);
    return nextFrame++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect = vi.fn();
      constructor(callback: () => void) {
        observers.push({ callback, disconnect: this.disconnect });
      }
      observe() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Runs the pending frame at `now` ms. */
function tick(now: number) {
  const pending = [...frames.values()];
  frames.clear();
  for (const cb of pending) {
    cb(now);
  }
}

function fakeRenderer() {
  const canvas = { style: {} as Record<string, string>, remove: vi.fn() };
  const renderer = {
    domElement: canvas,
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
    forceContextLoss: vi.fn(),
  };
  // A stand-in for WebGL, which Node lacks: the game only uses these members of the renderer.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions
  return { renderer, canvas, asWebGL: renderer as unknown as WebGLRenderer };
}

function fakeContainer() {
  const container = { clientWidth: 800, clientHeight: 400, append: vi.fn() };
  // A stand-in for the DOM, which Node lacks: the shell only reads the size and appends its canvas.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions
  return { el: container as unknown as HTMLElement, container };
}

function options(extra: Partial<MountOptions> = {}): MountOptions {
  return { scene, scripts: { Probe }, systems: [], ...extra };
}

/** A render hook that only records what it was given and called with. */
function recordingHook() {
  let seen: World | undefined;
  let camera: (() => PerspectiveCamera) | undefined;
  const hook = { resize: vi.fn(), render: vi.fn(), dispose: vi.fn() };
  const render = (ctx: RenderContext) => {
    seen = ctx.world;
    camera = ctx.camera;
    return hook;
  };
  return {
    render,
    hook,
    camera: (): PerspectiveCamera => camera!(),
    world: (): World => {
      if (seen === undefined) {
        throw new Error("render hook not created");
      }
      return seen;
    },
  };
}

/** Mounts `opts` on a fake container and lets Rapier finish starting. */
async function mounted(opts: MountOptions, fake = fakeRenderer()) {
  const { el, container } = fakeContainer();
  const instance = mountWith(el, opts, () => fake.asWebGL);
  await initPhysics();
  return { instance, fake, container };
}

describe("mount", () => {
  it("throws for JSON that is not a Three.js scene", () => {
    expect(() =>
      mountWith(fakeContainer().el, options({ scene: {} }), () => fakeRenderer().asWebGL),
    ).toThrow("Not a Three.js scene");
  });

  it("throws at once for a scene naming an unknown script, naming the node", () => {
    const broken = sceneOf([{ name: "X", scripts: [{ type: "Nope" }] }]);
    expect(() =>
      mountWith(fakeContainer().el, options({ scene: broken }), () => fakeRenderer().asWebGL),
    ).toThrow('Unknown script "Nope" on node "X"');
  });

  it("builds the scene", async () => {
    const rec = recordingHook();
    await mounted(options({ render: rec.render }));
    expect(rec.world().root.children.map((n) => n.name)).toEqual(["Probe", "Camera"]);
  });

  it("fills the container with the renderer's canvas", async () => {
    const { fake, container } = await mounted(options());
    expect(container.append).toHaveBeenCalledWith(fake.canvas);
    expect(fake.canvas.style).toEqual({ display: "block", width: "100%", height: "100%" });
    expect(fake.renderer.setPixelRatio).toHaveBeenCalledWith(1.5);
    expect(fake.renderer.setSize).toHaveBeenCalledWith(800, 400, false);
  });
});

describe("send", () => {
  const seen = vi.fn();
  const bindings = [
    {
      source: "src",
      owner: "p1",
      read(message: unknown, input: { tap(name: string): void }) {
        seen(message);
        input.tap("go");
      },
    },
  ];
  const input = { actions: { go: "button" as const }, bindings };

  it("drops a message before Rapier is ready and delivers it after start", async () => {
    seen.mockClear();
    const rec = recordingHook();
    const { el } = fakeContainer();
    const instance = mountWith(
      el,
      options({ input, render: rec.render }),
      () => fakeRenderer().asWebGL,
    );
    instance.send("src", "early");
    expect(seen).not.toHaveBeenCalled();
    await initPhysics();
    instance.send("src", "late");
    expect(seen.mock.calls).toEqual([["late"]]);
    expect(rec.world().input("p1").pressed("go")).toBe(true);
  });

  it("drops a message after stop", async () => {
    seen.mockClear();
    const { instance } = await mounted(options({ input }));
    instance.stop();
    instance.send("src", "late");
    expect(seen).not.toHaveBeenCalled();
  });
});

describe("frame loop", () => {
  it("steps the world with dt 0 first, then the frame time clamped to maxDt", async () => {
    await mounted(options());
    tick(1000);
    tick(1100);
    tick(1110);
    expect(dts).toEqual([0, MAX_DT, expect.closeTo(0.01)]);
  });

  it("caps dt at the given maxDt", async () => {
    await mounted(options({ maxDt: 0.5 }));
    tick(0);
    tick(10_000);
    expect(dts).toEqual([0, 0.5]);
  });

  it("renders the world root from the first perspective camera by default", async () => {
    const { fake } = await mounted(options());
    tick(0);
    expect(fake.renderer.render).toHaveBeenCalledTimes(1);
    const [drawn, camera] = fake.renderer.render.mock.calls[0];
    expect(drawn).toBeInstanceOf(Scene);
    const root: Object3D = drawn.children[0];
    expect(root.children.map((n) => n.name)).toEqual(["Probe", "Camera"]);
    const cameraNode = root.children[1];
    expect(camera).toBeInstanceOf(PerspectiveCamera);
    expect(camera).toBe(cameraNode);
    expect(camera.aspect).toBe(2);
  });

  it("uses the render hook instead, with dt, and resizes renderer, cameras and hook", async () => {
    const rec = recordingHook();
    const { fake, container } = await mounted(options({ render: rec.render }));
    tick(0);
    tick(20);
    expect(rec.hook.render.mock.calls).toEqual([[0], [expect.closeTo(0.02)]]);
    expect(fake.renderer.render).not.toHaveBeenCalled();
    expect(rec.hook.resize).toHaveBeenCalledWith(800, 400);
    expect(rec.camera().aspect).toBe(2);
    container.clientWidth = 1200;
    observers[0].callback();
    expect(fake.renderer.setSize).toHaveBeenLastCalledWith(1200, 400, false);
    expect(rec.hook.resize).toHaveBeenLastCalledWith(1200, 400);
    expect(rec.camera().aspect).toBe(3);
  });
});

describe("stop", () => {
  it("cancels the frame and tears down world, hook, renderer, canvas and resize observer", async () => {
    const rec = recordingHook();
    const destroyed = vi.fn();
    class Torn extends Script {
      destroy() {
        destroyed();
      }
    }
    const { instance, fake } = await mounted(
      options({
        scene: sceneOf([{ name: "T", scripts: [{ type: "Torn" }] }]),
        scripts: { Torn },
        render: rec.render,
      }),
    );
    tick(0);
    instance.stop();
    expect(frames.size).toBe(0);
    expect(destroyed).toHaveBeenCalledTimes(1);
    expect(rec.hook.dispose).toHaveBeenCalledTimes(1);
    expect(fake.renderer.dispose).toHaveBeenCalledTimes(1);
    expect(fake.canvas.remove).toHaveBeenCalledTimes(1);
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
  });

  it("before Rapier is up runs no frame and throws nothing", async () => {
    const fake = fakeRenderer();
    const instance = mountWith(fakeContainer().el, options(), () => fake.asWebGL);
    instance.stop();
    await initPhysics();
    expect(frames.size).toBe(0);
    expect(dts).toEqual([]);
    expect(fake.canvas.remove).not.toHaveBeenCalled();
  });
});

describe("keyboard", () => {
  it("listens on window only when asked, sends key messages, and stops with the mount", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const seen = vi.fn();
    const input = {
      actions: { go: "button" as const },
      bindings: [{ source: "keyboard", owner: "p1", takes: (k: string) => k === "g", read: seen }],
    };
    const { instance } = await mounted(options({ input, keyboard: true }));
    const down = Object.assign(new Event("keydown", { cancelable: true }), { key: "G" });
    target.dispatchEvent(down);
    expect(seen.mock.calls[0][0]).toEqual({ key: "G", down: true });
    expect(down.defaultPrevented).toBe(true);
    instance.stop();
    target.dispatchEvent(Object.assign(new Event("keydown"), { key: "G" }));
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
