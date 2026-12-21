import { describe, expect, it } from "vite-plus/test";
import { Collider } from "./collider.ts";
import { Script } from "./script.ts";
import { sceneOf } from "./testScene.ts";
import type { NodeSpec } from "./testScene.ts";
import { createWorld } from "./world.ts";
import type { System } from "./world.ts";

class Ball extends Script {}
class Paddle extends Script {}

type Vec3 = [number, number, number];

function collider(
  name: string,
  position: Vec3,
  params: Record<string, number | string> = {},
): NodeSpec {
  return { name, scripts: [{ type: "Collider", params }], position };
}

function box(name: string, x: number, z = 0, size = 2, group = "default"): NodeSpec {
  return collider(name, [x, 0, z], { width: size, depth: size, group });
}

function circle(name: string, x: number, z = 0, radius = 1, group = "default"): NodeSpec {
  return collider(name, [x, 0, z], { shape: "circle", radius, group });
}

function world(nodes: Array<NodeSpec>, systems: Array<System> = [], maxStep?: number) {
  return createWorld({
    scene: sceneOf(nodes),
    scripts: { Ball, Paddle },
    systems,
    players: [],
    maxStep,
  });
}

function hits(nodes: Array<NodeSpec>) {
  return world(nodes).overlaps("default", "default");
}

describe("box and box", () => {
  it("overlap: the normal pushes a out of b, depth is the least overlap", () => {
    const [hit] = hits([box("A", 0), box("B", 1.5)]);
    expect(hit.a.node.name).toBe("A");
    expect(hit.b.node.name).toBe("B");
    expect(hit.normal).toEqual({ x: -1, z: 0 });
    expect(hit.depth).toBeCloseTo(0.5);
  });

  it("count touching as an overlap of depth 0", () => {
    const list = hits([box("A", 0), box("B", 2)]);
    expect(list).toHaveLength(1);
    expect(list[0].depth).toBe(0);
  });

  it("miss when apart", () => {
    expect(hits([box("A", 0), box("B", 2.01)])).toEqual([]);
  });

  it("push out along z when z overlaps least", () => {
    const [hit] = hits([box("A", 0, 1.8), box("B", 0.5, 0)]);
    expect(hit.normal).toEqual({ x: 0, z: 1 });
    expect(hit.depth).toBeCloseTo(0.2);
  });
});

describe("circle and circle", () => {
  it("overlap by centre distance", () => {
    const [hit] = hits([circle("A", 0), circle("B", 1.5)]);
    expect(hit.normal).toEqual({ x: -1, z: 0 });
    expect(hit.depth).toBeCloseTo(0.5);
  });

  it("miss when apart", () => {
    expect(hits([circle("A", 0), circle("B", 2.01)])).toEqual([]);
  });
});

describe("box and circle", () => {
  it("miss in the corner gap", () => {
    expect(hits([box("A", 0), circle("B", 1.4, 1.4, 0.5)])).toEqual([]);
  });

  it("overlap at the side, normal pushing a out of b", () => {
    const [hit] = hits([box("A", 0), circle("B", 1.2, 0, 0.5)]);
    expect(hit.normal).toEqual({ x: -1, z: 0 });
    expect(hit.depth).toBeCloseTo(0.3);
  });

  it("push a circle out of a box when the circle comes first", () => {
    const [hit] = hits([circle("A", 1.2, 0, 0.5), box("B", 0)]);
    expect(hit.normal).toEqual({ x: 1, z: 0 });
    expect(hit.depth).toBeCloseTo(0.3);
  });

  it("push a centre inside the box out along the nearest side", () => {
    const [hit] = hits([circle("A", 0, 0.8, 0.5), box("B", 0)]);
    expect(hit.normal).toEqual({ x: 0, z: 1 });
    expect(hit.depth).toBeCloseTo(0.7);
  });
});

it("multiplies sizes by the node's world scale", () => {
  const scaled: NodeSpec = {
    name: "Small",
    scale: [0.01, 0.01, 0.01],
    children: [collider("A", [0, 0, 0], { width: 100, depth: 100 })],
  };
  expect(hits([scaled, box("B", 0.99, 0, 1)])).toHaveLength(1);
  expect(hits([scaled, box("B", 1.01, 0, 1)])).toEqual([]);
});

it("treats a mirrored node's negative scale as its size", () => {
  const mirrored: NodeSpec = { name: "Mirrored", scale: [-1, 1, 1], children: [box("A", 0)] };
  expect(hits([mirrored, box("B", 1.5)])).toHaveLength(1);
});

describe("overlaps", () => {
  it("returns pairs with a from the first group and b from the second", () => {
    const w = world([box("B", 0, 0, 2, "b"), box("A", 1, 0, 2, "a"), box("C", 0.5, 0, 2, "c")]);
    const list = w.overlaps("a", "b");
    expect(list).toHaveLength(1);
    expect(list[0].a.params.group).toBe("a");
    expect(list[0].b.params.group).toBe("b");
  });

  it("lists each pair within one group once and never a collider with itself", () => {
    const w = world([
      box("K1", 0, 0, 2, "kart"),
      box("K2", 1, 0, 2, "kart"),
      box("K3", 1.5, 0, 2, "kart"),
    ]);
    const pairs = w.overlaps("kart", "kart").map((h) => `${h.a.node.name}-${h.b.node.name}`);
    expect(pairs).toEqual(["K1-K2", "K1-K3", "K2-K3"]);
  });

  it("sees positions a system moved in the previous substep", () => {
    const seen: Array<number> = [];
    const mover: System = (w) => {
      seen.push(w.overlaps("default", "default").length);
      w.first(Collider).node.position.x += 1;
    };
    const w = world([box("A", -3), box("B", 0)], [mover], 0.01);
    w.step(0.03);
    expect(seen).toEqual([0, 1, 1]);
  });
});

describe("owner", () => {
  it("returns the nearest ancestor's script of the class", () => {
    const w = world([
      {
        name: "Ball",
        scripts: [{ type: "Ball" }],
        children: [{ name: "Body", children: [box("Hit", 0)] }],
      },
      { name: "Paddle", scripts: [{ type: "Paddle" }], children: [box("Hit", 1)] },
    ]);
    const [hit] = w.overlaps("default", "default");
    expect(hit.a.owner(Ball)).toBe(w.first(Ball));
    expect(hit.b.owner(Paddle)).toBe(w.first(Paddle));
    expect(() => hit.b.owner(Ball)).toThrow(/Ball/);
  });
});

describe("outline", () => {
  it("builds a child flagged editorOnly that play hides", () => {
    const w = world([box("A", 0), circle("B", 5)]);
    for (const c of w.all(Collider)) {
      const [outline] = c.node.children;
      expect(outline.userData.editorOnly).toBe(true);
      expect(outline.visible).toBe(false);
    }
  });

  it("hides the outline of a spawned collider too", () => {
    const w = world([]);
    const spawned = w.spawn("Collider");
    expect(spawned.node.children[0].visible).toBe(false);
  });
});
