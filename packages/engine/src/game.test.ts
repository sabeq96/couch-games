import { PerspectiveCamera, Scene } from "three";
import type { WebGLRenderer, Object3D } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { GameContext } from "./contract.ts";
import { initPhysics } from "./collider.ts";
import { sceneGameWith } from "./game.ts";
import type { RenderContext, SceneGameOptions } from "./game.ts";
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

class Ender extends Script {
  update() {
    this.world.end({ scores: [{ playerId: "p1", score: 1 }] });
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

/** Lets `create` finish starting: it waits for Rapier. */
async function begin<T>(instance: T): Promise<T> {
  await initPhysics();
  return instance;
}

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

function fakeContext() {
  const container = { clientWidth: 800, clientHeight: 400, append: vi.fn() };
  const ctx = {
    // A stand-in for the DOM, which Node lacks: the game only reads the size and appends its canvas.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions
    container: container as unknown as HTMLElement,
    players: [{ id: "p1", name: "One", index: 0, color: "#ff0000" }],
    end: vi.fn(),
  } satisfies GameContext;
  return { ctx, container };
}

function options(extra: Partial<SceneGameOptions> = {}): SceneGameOptions {
  return {
    id: "probe",
    name: "Probe",
    minPlayers: 1,
    maxPlayers: 2,
    controller: "tilt",
    scene,
    scripts: { Probe, Ender },
    systems: [],
    maxDt: MAX_DT,
    ...extra,
  };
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

describe("defineSceneGame", () => {
  it("returns a GameDefinition with the game's fields, scene, scripts and systems", () => {
    const systems = [() => {}];
    const game = sceneGameWith(options({ systems }), () => fakeRenderer().asWebGL);
    expect(game).toMatchObject({
      id: "probe",
      name: "Probe",
      minPlayers: 1,
      maxPlayers: 2,
      controller: "tilt",
      scripts: { Probe, Ender },
      systems,
    });
    expect(game.scene).toEqual(scene);
  });

  it("takes a scene as typed by a JSON import", () => {
    const json: unknown = structuredClone(scene);
    const game = sceneGameWith(options({ scene: json }), () => fakeRenderer().asWebGL);
    expect(game.scene).toEqual(scene);
  });

  it("throws for JSON that is not a Three.js scene", () => {
    expect(() => sceneGameWith(options({ scene: {} }), () => fakeRenderer().asWebGL)).toThrow(
      "Not a Three.js scene",
    );
  });

  it("does not throw at definition for a scene naming an unknown script; play and create do", () => {
    const broken = sceneOf([{ name: "X", scripts: [{ type: "Nope" }] }]);
    const game = sceneGameWith(options({ scene: broken }), () => fakeRenderer().asWebGL);
    expect(() => game.play(fakeContext().ctx, broken)).toThrow('Unknown script "Nope" on node "X"');
    expect(() => game.create(fakeContext().ctx)).toThrow('Unknown script "Nope" on node "X"');
  });
});

describe("create and play", () => {
  it("create builds the game's scene", async () => {
    const rec = recordingHook();
    const game = sceneGameWith(options({ render: rec.render }), () => fakeRenderer().asWebGL);
    await begin(game.create(fakeContext().ctx));
    expect(rec.world().root.children.map((n) => n.name)).toEqual(["Probe", "Camera"]);
  });

  it("play builds the scene it is given, not the game's", async () => {
    const rec = recordingHook();
    const game = sceneGameWith(options({ render: rec.render }), () => fakeRenderer().asWebGL);
    const other = sceneOf([{ name: "Other", scripts: [{ type: "Probe" }] }]);
    await begin(game.play(fakeContext().ctx, other));
    expect(rec.world().root.children.map((n) => n.name)).toEqual(["Other"]);
  });

  it("play throws at once for a scene naming an unknown script", () => {
    const game = sceneGameWith(options(), () => fakeRenderer().asWebGL);
    const broken = sceneOf([{ name: "X", scripts: [{ type: "Nope" }] }]);
    expect(() => game.play(fakeContext().ctx, broken)).toThrow('Unknown script "Nope" on node "X"');
  });

  it("routes input to the world", async () => {
    const rec = recordingHook();
    const game = sceneGameWith(options({ render: rec.render }), () => fakeRenderer().asWebGL);
    const instance = await begin(game.create(fakeContext().ctx));
    instance.input("p1", { tilt: 0.5 });
    expect(rec.world().input("p1").axis("tilt")).toBe(0.5);
  });

  it("fills the container with the renderer's canvas", async () => {
    const fake = fakeRenderer();
    const { ctx, container } = fakeContext();
    await begin(sceneGameWith(options(), () => fake.asWebGL).create(ctx));
    expect(container.append).toHaveBeenCalledWith(fake.canvas);
    expect(fake.canvas.style).toEqual({ display: "block", width: "100%", height: "100%" });
    expect(fake.renderer.setPixelRatio).toHaveBeenCalledWith(1.5);
    expect(fake.renderer.setSize).toHaveBeenCalledWith(800, 400, false);
  });
});

describe("frame loop", () => {
  it("steps the world with dt 0 first, then the frame time clamped to maxDt", async () => {
    const game = sceneGameWith(options(), () => fakeRenderer().asWebGL);
    await begin(game.create(fakeContext().ctx));
    tick(1000);
    tick(1100);
    tick(1110);
    expect(dts).toEqual([0, MAX_DT, expect.closeTo(0.01)]);
  });

  it("forwards world.end to ctx.end once", async () => {
    const { ctx } = fakeContext();
    const game = sceneGameWith(
      options({
        scene: sceneOf([{ name: "E", scripts: [{ type: "Ender" }] }]),
        render: recordingHook().render,
      }),
      () => fakeRenderer().asWebGL,
    );
    await begin(game.create(ctx));
    tick(0);
    tick(16);
    tick(32);
    expect(ctx.end).toHaveBeenCalledTimes(1);
    expect(ctx.end).toHaveBeenCalledWith({ scores: [{ playerId: "p1", score: 1 }] });
  });

  it("renders the world root from the first perspective camera by default", async () => {
    const fake = fakeRenderer();
    const game = sceneGameWith(options(), () => fake.asWebGL);
    await begin(game.create(fakeContext().ctx));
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
    const fake = fakeRenderer();
    const rec = recordingHook();
    const { ctx, container } = fakeContext();
    const game = sceneGameWith(options({ render: rec.render }), () => fake.asWebGL);
    await begin(game.create(ctx));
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
    const fake = fakeRenderer();
    const rec = recordingHook();
    const destroyed = vi.fn();
    class Torn extends Script {
      destroy() {
        destroyed();
      }
    }
    const game = sceneGameWith(
      options({
        scene: sceneOf([{ name: "T", scripts: [{ type: "Torn" }] }]),
        scripts: { Torn },
        render: rec.render,
      }),
      () => fake.asWebGL,
    );
    const instance = await begin(game.create(fakeContext().ctx));
    tick(0);
    instance.stop();
    expect(frames.size).toBe(0);
    expect(destroyed).toHaveBeenCalledTimes(1);
    expect(rec.hook.dispose).toHaveBeenCalledTimes(1);
    expect(fake.renderer.dispose).toHaveBeenCalledTimes(1);
    expect(fake.canvas.remove).toHaveBeenCalledTimes(1);
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
  });
});

describe("before Rapier is up", () => {
  it("stop() before init resolves runs no frame and throws nothing", async () => {
    const fake = fakeRenderer();
    const game = sceneGameWith(options(), () => fake.asWebGL);
    const instance = game.create(fakeContext().ctx);
    instance.input("p1", { tilt: 1 });
    instance.stop();
    await initPhysics();
    expect(frames.size).toBe(0);
    expect(dts).toEqual([]);
    expect(fake.canvas.remove).not.toHaveBeenCalled();
  });
});
