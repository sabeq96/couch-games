import { Object3D } from "three";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Script } from "./script.ts";
import type { ScriptRegistry } from "./script.ts";
import { sceneOf } from "./testScene.ts";
import { createWorld } from "./world.ts";
import type { System, World } from "./world.ts";

let log: Array<string> = [];

class Probe extends Script<{ n: number }> {
  static params = { n: 1 };
  seenWorld: World | undefined;
  build() {
    log.push(`build ${this.node.name}`);
  }
  ready() {
    this.seenWorld = this.world;
    log.push(`ready ${this.node.name}`);
  }
  update(dt: number) {
    log.push(`update ${this.node.name} ${dt}`);
  }
  destroy() {
    log.push(`destroy ${this.node.name}`);
  }
}

class Missing extends Script {}

const scripts: ScriptRegistry = { Probe };

const probe = [{ type: "Probe" }];
const nodes = [
  { name: "A", scripts: probe, children: [{ name: "B", scripts: probe }] },
  { name: "C", scripts: probe },
];
const scene = sceneOf(nodes);

async function world(
  systems: Array<System> = [],
  options: { maxStep?: number; layout?: "tilt" | "dpad" } = {},
) {
  return createWorld({ scene, scripts, systems, players: [], layout: "tilt", ...options });
}

beforeEach(() => {
  log = [];
});

describe("createWorld", () => {
  it("builds every node, then readies every node, in tree order", async () => {
    await world();
    expect(log).toEqual(["build A", "build B", "build C", "ready A", "ready B", "ready C"]);
  });

  it("lets scripts read their world in ready", async () => {
    const w = await world();
    expect(w.all(Probe).map((p) => p.seenWorld)).toEqual([w, w, w]);
  });
});

describe("step", () => {
  it("runs systems in substeps of dt/n, then each script's update once with the full dt", async () => {
    const sys1: System = (_w, dt) => log.push(`sys1 ${dt}`);
    const sys2: System = (_w, dt) => log.push(`sys2 ${dt}`);
    const w = await world([sys1, sys2], { maxStep: 0.02 });
    log = [];
    w.step(0.05);
    const sub = 0.05 / 3;
    expect(log).toEqual([
      `sys1 ${sub}`,
      `sys2 ${sub}`,
      `sys1 ${sub}`,
      `sys2 ${sub}`,
      `sys1 ${sub}`,
      `sys2 ${sub}`,
      "update A 0.05",
      "update B 0.05",
      "update C 0.05",
    ]);
  });

  it("runs systems once with the full dt without maxStep", async () => {
    const w = await world([(_w, dt) => log.push(`sys ${dt}`)]);
    log = [];
    w.step(0.05);
    expect(log.filter((l) => l.startsWith("sys"))).toEqual(["sys 0.05"]);
  });
});

describe("events", () => {
  it("shows a system's event to that frame's updates only", async () => {
    let frame = 0;
    const seen: Array<string> = [];
    const emitter: System = (w) => {
      seen.push(`sys ${frame} ${w.events().length}`);
      if (frame === 1) {
        w.emit({ type: "hit" });
      }
    };
    class Watcher extends Script {
      update() {
        seen.push(`update ${frame} ${this.world.events().length}`);
      }
    }
    const w = await createWorld({
      scene: sceneOf([{ name: "W", scripts: [{ type: "Watcher" }] }]),
      scripts: { Watcher },
      systems: [emitter],
      players: [],
      layout: "tilt",
    });
    frame = 1;
    w.step(0.016);
    frame = 2;
    w.step(0.016);
    expect(seen).toEqual(["sys 1 0", "update 1 1", "sys 2 0", "update 2 0"]);
  });

  it("shows a script's event to the next frame's systems and updates, then drops it", async () => {
    let frame = 0;
    const seen: Array<string> = [];
    const watcher: System = (w) => {
      seen.push(`sys ${frame} ${w.events().length}`);
    };
    class Emitter extends Script {
      update() {
        seen.push(`update ${frame} ${this.world.events().length}`);
        if (frame === 1) {
          this.world.emit({ type: "goal" });
        }
      }
    }
    const w = await createWorld({
      scene: sceneOf([{ name: "E", scripts: [{ type: "Emitter" }] }]),
      scripts: { Emitter },
      systems: [watcher],
      players: [],
      layout: "tilt",
    });
    for (frame = 1; frame <= 3; frame++) {
      w.step(0.016);
    }
    expect(seen).toEqual([
      "sys 1 0",
      "update 1 0",
      "sys 2 1",
      "update 2 1",
      "sys 3 0",
      "update 3 0",
    ]);
  });
});

describe("queries", () => {
  it("all returns scripts of a class in tree order", async () => {
    const w = await world();
    expect(w.all(Probe).map((p) => p.node.name)).toEqual(["A", "B", "C"]);
  });

  it("first returns the first script of a class and throws if there is none", async () => {
    const w = await world();
    expect(w.first(Probe).node.name).toBe("A");
    expect(() => w.first(Missing)).toThrow();
  });
});

describe("input", () => {
  it("returns the latest input per player", async () => {
    const w = await world();
    w.setInput("p1", { tilt: 0.5 });
    expect(w.input("p1").axis("tilt")).toBe(0.5);
    expect(w.input("p2").axis("tilt")).toBe(0);
  });
  it("keeps pressed for one frame, seen by systems and scripts, then clears it", async () => {
    const seen: Array<boolean> = [];
    const w = await world([(world) => seen.push(world.input("p1").pressed("a"))], {
      layout: "dpad",
    });
    w.setInput("p1", { button: "a" });
    w.step(0.1);
    w.step(0.1);
    expect(seen).toEqual([true, false]);
  });
});

describe("random", () => {
  it("uses the random option", async () => {
    const w = await createWorld({
      scene,
      scripts,
      systems: [],
      players: [],
      layout: "tilt",
      random: () => 0.25,
    });
    expect(w.random()).toBe(0.25);
  });

  it("defaults to Math.random", async () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0.75);
    expect((await world()).random()).toBe(0.75);
    spy.mockRestore();
  });
});

describe("end", () => {
  it("forwards only the first result", async () => {
    const end = vi.fn();
    const w = await createWorld({ scene, scripts, systems: [], players: [], layout: "tilt", end });
    const first = { scores: [{ playerId: "p1", score: 3 }] };
    w.end(first);
    w.end({ scores: [{ playerId: "p2", score: 1 }] });
    w.end({ scores: [] });
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith(first);
  });
});

describe("spawn and remove", () => {
  it("spawns a built, readied script under the root by default", async () => {
    const w = await world();
    log = [];
    const spawned = w.spawn("Probe", { n: 2 });
    expect(spawned).toBeInstanceOf(Probe);
    expect(spawned.node.name).toBe("Probe");
    expect(spawned.node.parent).toBe(w.root);
    expect(spawned.params).toEqual({ n: 2 });
    expect(log).toEqual(["build Probe", "ready Probe"]);
    expect(w.all(Probe)).toContain(spawned);
  });

  it("spawns under a given parent", async () => {
    const w = await world();
    const parent = w.first(Probe).node;
    const spawned = w.spawn("Probe", {}, parent);
    expect(spawned.node.parent).toBe(parent);
    expect(spawned.params).toEqual({ n: 1 });
  });

  it("spawns built-in scripts", async () => {
    const w = await world();
    expect(w.spawn("Collider").node.children).toHaveLength(1);
  });

  it("flags a spawned node and what its scripts add as runtime", async () => {
    const w = await world();
    const { node } = w.spawn("Collider");
    expect(node.userData.runtime).toBe(true);
    expect(node.children[0].userData.runtime).toBe(true);
    expect(w.root.children[0].userData.runtime).toBeUndefined();
  });

  it("flags objects added in ready() as runtime", async () => {
    class Adds extends Script {
      ready() {
        this.node.add(new Object3D());
      }
    }
    const w = await createWorld({
      scene: sceneOf([{ name: "N", scripts: [{ type: "Adds" }] }]),
      scripts: { Adds },
      systems: [],
      players: [],
      layout: "tilt",
    });
    const [n] = w.root.children;
    expect(n.userData.runtime).toBeUndefined();
    expect(n.children[0].userData.runtime).toBe(true);
  });

  it("removes a node: destroys its and its descendants' scripts and detaches it", async () => {
    const w = await world();
    const a = w.first(Probe).node;
    log = [];
    w.remove(a);
    expect(log).toEqual(["destroy A", "destroy B"]);
    expect(a.parent).toBeNull();
    expect(w.all(Probe).map((p) => p.node.name)).toEqual(["C"]);
  });
});

describe("dispose", () => {
  it("destroys every remaining script once", async () => {
    const w = await world();
    w.remove(w.all(Probe)[2].node);
    log = [];
    w.dispose();
    expect(log).toEqual(["destroy A", "destroy B"]);
  });
});

it("keeps the players and has no container unless given one", async () => {
  const players = [{ id: "p1", name: "One", index: 0, color: "#f00" }];
  const w = await createWorld({ scene, scripts, systems: [], players, layout: "tilt" });
  expect(w.container).toBeUndefined();
  expect(w.players).toBe(players);
  expect(w.root).toBeInstanceOf(Object3D);
});

describe("review fixes", () => {
  it("does not update a script another script removed earlier in the same frame", async () => {
    class Remover extends Script {
      update() {
        log.push("update Remover");
        this.world.remove(this.world.all(Probe)[0].node);
      }
    }
    const w = await createWorld({
      scene: sceneOf([{ name: "R", scripts: [{ type: "Remover" }] }, ...nodes]),
      scripts: { Probe, Remover },
      systems: [],
      players: [],
      layout: "tilt",
    });
    log = [];
    w.step(0.016);
    expect(log).toEqual(["update Remover", "destroy A", "destroy B", "update C 0.016"]);
  });

  it("spawn rejects an unknown script or param by name", async () => {
    const w = await world();
    expect(() => w.spawn("Nope")).toThrow(/Unknown script "Nope"/);
    expect(() => w.spawn("Probe", { speed: 2 })).toThrow(/Unknown param "speed"/);
    expect(() => w.spawn("Probe", { n: "two" })).toThrow(/Param "n".* must be a number/);
  });

  it("dispose twice destroys each script once", async () => {
    const w = await world();
    w.dispose();
    log = [];
    w.dispose();
    expect(log).toEqual([]);
  });
});
