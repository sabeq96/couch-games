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

function world(systems: Array<System> = [], options: { maxStep?: number } = {}) {
  return createWorld({ scene, scripts, systems, players: [], ...options });
}

beforeEach(() => {
  log = [];
});

describe("createWorld", () => {
  it("builds every node, then readies every node, in tree order", () => {
    world();
    expect(log).toEqual(["build A", "build B", "build C", "ready A", "ready B", "ready C"]);
  });

  it("lets scripts read their world in ready", () => {
    const w = world();
    expect(w.all(Probe).map((p) => p.seenWorld)).toEqual([w, w, w]);
  });
});

describe("step", () => {
  it("runs systems in substeps of dt/n, then each script's update once with the full dt", () => {
    const sys1: System = (_w, dt) => log.push(`sys1 ${dt}`);
    const sys2: System = (_w, dt) => log.push(`sys2 ${dt}`);
    const w = world([sys1, sys2], { maxStep: 0.02 });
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

  it("runs systems once with the full dt without maxStep", () => {
    const w = world([(_w, dt) => log.push(`sys ${dt}`)]);
    log = [];
    w.step(0.05);
    expect(log.filter((l) => l.startsWith("sys"))).toEqual(["sys 0.05"]);
  });
});

describe("events", () => {
  it("shows a system's event to that frame's updates only", () => {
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
    const w = createWorld({
      scene: sceneOf([{ name: "W", scripts: [{ type: "Watcher" }] }]),
      scripts: { Watcher },
      systems: [emitter],
      players: [],
    });
    frame = 1;
    w.step(0.016);
    frame = 2;
    w.step(0.016);
    expect(seen).toEqual(["sys 1 0", "update 1 1", "sys 2 0", "update 2 0"]);
  });

  it("shows a script's event to the next frame's systems and updates, then drops it", () => {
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
    const w = createWorld({
      scene: sceneOf([{ name: "E", scripts: [{ type: "Emitter" }] }]),
      scripts: { Emitter },
      systems: [watcher],
      players: [],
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
  it("all returns scripts of a class in tree order", () => {
    const w = world();
    expect(w.all(Probe).map((p) => p.node.name)).toEqual(["A", "B", "C"]);
  });

  it("first returns the first script of a class and throws if there is none", () => {
    const w = world();
    expect(w.first(Probe).node.name).toBe("A");
    expect(() => w.first(Missing)).toThrow();
  });
});

describe("input", () => {
  it("returns the latest input per player", () => {
    const w = world();
    w.setInput("p1", { tilt: 0.5 });
    expect(w.input("p1")).toEqual({ tilt: 0.5 });
    expect(w.input("p2")).toBeUndefined();
  });
});

describe("random", () => {
  it("uses the random option", () => {
    const w = createWorld({ scene, scripts, systems: [], players: [], random: () => 0.25 });
    expect(w.random()).toBe(0.25);
  });

  it("defaults to Math.random", () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0.75);
    expect(world().random()).toBe(0.75);
    spy.mockRestore();
  });
});

describe("end", () => {
  it("forwards only the first result", () => {
    const end = vi.fn();
    const w = createWorld({ scene, scripts, systems: [], players: [], end });
    const first = { scores: [{ playerId: "p1", score: 3 }] };
    w.end(first);
    w.end({ scores: [{ playerId: "p2", score: 1 }] });
    w.end({ scores: [] });
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith(first);
  });
});

describe("spawn and remove", () => {
  it("spawns a built, readied script under the root by default", () => {
    const w = world();
    log = [];
    const spawned = w.spawn("Probe", { n: 2 });
    expect(spawned).toBeInstanceOf(Probe);
    expect(spawned.node.name).toBe("Probe");
    expect(spawned.node.parent).toBe(w.root);
    expect(spawned.params).toEqual({ n: 2 });
    expect(log).toEqual(["build Probe", "ready Probe"]);
    expect(w.all(Probe)).toContain(spawned);
  });

  it("spawns under a given parent", () => {
    const w = world();
    const parent = w.first(Probe).node;
    const spawned = w.spawn("Probe", {}, parent);
    expect(spawned.node.parent).toBe(parent);
    expect(spawned.params).toEqual({ n: 1 });
  });

  it("spawns built-in scripts", () => {
    const w = world();
    expect(w.spawn("Collider").node.children).toHaveLength(1);
  });

  it("flags a spawned node and what its scripts add as runtime", () => {
    const w = world();
    const { node } = w.spawn("Collider");
    expect(node.userData.runtime).toBe(true);
    expect(node.children[0].userData.runtime).toBe(true);
    expect(w.root.children[0].userData.runtime).toBeUndefined();
  });

  it("flags objects added in ready() as runtime", () => {
    class Adds extends Script {
      ready() {
        this.node.add(new Object3D());
      }
    }
    const w = createWorld({
      scene: sceneOf([{ name: "N", scripts: [{ type: "Adds" }] }]),
      scripts: { Adds },
      systems: [],
      players: [],
    });
    const [n] = w.root.children;
    expect(n.userData.runtime).toBeUndefined();
    expect(n.children[0].userData.runtime).toBe(true);
  });

  it("removes a node: destroys its and its descendants' scripts and detaches it", () => {
    const w = world();
    const a = w.first(Probe).node;
    log = [];
    w.remove(a);
    expect(log).toEqual(["destroy A", "destroy B"]);
    expect(a.parent).toBeNull();
    expect(w.all(Probe).map((p) => p.node.name)).toEqual(["C"]);
  });
});

describe("dispose", () => {
  it("destroys every remaining script once", () => {
    const w = world();
    w.remove(w.all(Probe)[2].node);
    log = [];
    w.dispose();
    expect(log).toEqual(["destroy A", "destroy B"]);
  });
});

it("keeps the players and has no container unless given one", () => {
  const players = [{ id: "p1", name: "One", index: 0, color: "#f00" }];
  const w = createWorld({ scene, scripts, systems: [], players });
  expect(w.container).toBeUndefined();
  expect(w.players).toBe(players);
  expect(w.root).toBeInstanceOf(Object3D);
});

describe("review fixes", () => {
  it("does not update a script another script removed earlier in the same frame", () => {
    class Remover extends Script {
      update() {
        log.push("update Remover");
        this.world.remove(this.world.all(Probe)[0].node);
      }
    }
    const w = createWorld({
      scene: sceneOf([{ name: "R", scripts: [{ type: "Remover" }] }, ...nodes]),
      scripts: { Probe, Remover },
      systems: [],
      players: [],
    });
    log = [];
    w.step(0.016);
    expect(log).toEqual(["update Remover", "destroy A", "destroy B", "update C 0.016"]);
  });

  it("spawn rejects an unknown script or param by name", () => {
    const w = world();
    expect(() => w.spawn("Nope")).toThrow(/Unknown script "Nope"/);
    expect(() => w.spawn("Probe", { speed: 2 })).toThrow(/Unknown param "speed"/);
    expect(() => w.spawn("Probe", { n: "two" })).toThrow(/Param "n".* must be a number/);
  });

  it("dispose twice destroys each script once", () => {
    const w = world();
    w.dispose();
    log = [];
    w.dispose();
    expect(log).toEqual([]);
  });
});
