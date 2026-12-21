import { BufferGeometry, Float32BufferAttribute, Mesh } from "three";
import { describe, expect, it } from "vite-plus/test";
import { Collider } from "./collider.ts";
import { Script } from "./script.ts";
import { sceneOf } from "./testScene.ts";
import type { NodeSpec } from "./testScene.ts";
import { createWorld } from "./world.ts";

class Ball extends Script {}

type Vec3 = [number, number, number];

function collider(
  name: string,
  position: Vec3,
  params: Record<string, number | string> = {},
  more: Partial<NodeSpec> = {},
): NodeSpec {
  return { name, scripts: [{ type: "Collider", params }], position, ...more };
}

function cube(name: string, x: number, group = "default"): NodeSpec {
  return collider(name, [x, 0, 0], { group });
}

function ball(name: string, x: number, group = "default"): NodeSpec {
  return collider(name, [x, 0, 0], { shape: "ball", group });
}

async function world(nodes: Array<NodeSpec>) {
  const w = await createWorld({
    scene: sceneOf(nodes),
    scripts: { Ball },
    systems: [],
    players: [],
    layout: "tilt",
  });
  w.root.updateMatrixWorld(true);
  return w;
}

async function hits(nodes: Array<NodeSpec>) {
  return (await world(nodes)).contacts("default", "default");
}

describe("cuboids", () => {
  it("overlap: one contact, depth is the overlap, the normal pushes a out of b", async () => {
    const [hit, ...rest] = await hits([cube("A", 0), cube("B", 0.9)]);
    expect(rest).toEqual([]);
    expect(hit.a.node.name).toBe("A");
    expect(hit.b.node.name).toBe("B");
    expect(hit.depth).toBeCloseTo(0.1);
    expect(hit.normal.x).toBeCloseTo(-1);
    expect(hit.normal.y).toBeCloseTo(0);
    expect(hit.normal.z).toBeCloseTo(0);
  });

  it("when a is the right one the normal points +x", async () => {
    const [hit] = await hits([cube("A", 0.9), cube("B", 0)]);
    expect(hit.normal.x).toBeCloseTo(1);
  });

  it("count touching as a contact of depth 0, and miss when apart", async () => {
    const touching = await hits([cube("A", 0), cube("B", 1)]);
    expect(touching).toHaveLength(1);
    expect(touching[0].depth).toBeCloseTo(0);
    expect(await hits([cube("A", 0), cube("B", 1.1)])).toEqual([]);
  });
});

describe("other shapes", () => {
  it("a ball against a cuboid", async () => {
    expect(await hits([ball("A", 0), cube("B", 0.9)])).toHaveLength(1);
    expect(await hits([ball("A", 0), cube("B", 1.1)])).toHaveLength(0);
  });

  it("a capsule against a cuboid", async () => {
    const capsule = collider("A", [0, 0, 0], { shape: "capsule", radius: 0.25, halfHeight: 1 });
    expect(await hits([capsule, cube("B", 0.7)])).toHaveLength(1);
  });

  it("a cylinder and a cone against a cuboid", async () => {
    for (const shape of ["cylinder", "cone"]) {
      expect(await hits([collider("A", [0, 0, 0], { shape }), cube("B", 0.9)])).toHaveLength(1);
    }
  });

  it("a convex hull and a trimesh take the node's own geometry", async () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute([-1, -1, -1, 1, -1, -1, 0, 1, -1, 0, 0, 1], 3),
    );
    geometry.setIndex([0, 1, 2, 0, 1, 3, 1, 2, 3, 0, 2, 3]);
    for (const shape of ["convexHull", "trimesh"]) {
      const mesh = new Mesh(geometry);
      const w = await world([
        collider("A", [0, 0, 0], { shape }, { object: mesh }),
        cube("B", 0.4),
      ]);
      expect(w.contacts("default", "default")).toHaveLength(1);
      w.root.getObjectByName("B")!.position.x = 3;
      w.root.updateMatrixWorld();
      expect(w.contacts("default", "default")).toHaveLength(0);
    }
  });
});

describe("groups", () => {
  it("the same group lists each pair once", async () => {
    const list = await hits([ball("A", 0), ball("B", 0.5), ball("C", 1)]);
    expect(list).toHaveLength(3);
  });

  it("different groups pair a from groupA with b from groupB", async () => {
    const w = await world([cube("A", 0, "x"), cube("B", 0.9, "y"), cube("C", 0.5, "y")]);
    expect(w.contacts("x", "y").map((c) => c.b.node.name)).toEqual(["B", "C"]);
    expect(w.contacts("y", "x").map((c) => c.b.node.name)).toEqual(["A", "A"]);
    expect(w.contacts("x", "x")).toEqual([]);
  });
});

describe("keeping in step with the node", () => {
  it("moving a node changes the next result", async () => {
    const w = await world([cube("A", 0), cube("B", 0.9)]);
    expect(w.contacts("default", "default")).toHaveLength(1);
    const b = w.root.getObjectByName("B")!;
    b.position.x = 5;
    w.root.updateMatrixWorld();
    expect(w.contacts("default", "default")).toHaveLength(0);
    b.position.x = 0.9;
    w.root.updateMatrixWorld();
    expect(w.contacts("default", "default")).toHaveLength(1);
  });

  it("changing a param changes the next result (a paddle grows)", async () => {
    const w = await world([cube("A", 0), collider("B", [0, 0, 1.4], { hz: 0.5 })]);
    expect(w.contacts("default", "default")).toHaveLength(0);
    const [, b] = w.all(Collider);
    b.params.hz = 1;
    expect(w.contacts("default", "default")).toHaveLength(1);
  });

  it("a node scaled to 2 doubles its sizes", async () => {
    const w = await world([cube("A", 0), cube("B", 1.4)]);
    expect(w.contacts("default", "default")).toHaveLength(0);
    w.root.getObjectByName("B")!.scale.set(2, 2, 2);
    w.root.updateMatrixWorld();
    expect(w.contacts("default", "default")).toHaveLength(1);
  });

  it("a ball takes the largest absolute scale", async () => {
    const a = collider("A", [0, 0, 0], { shape: "ball" }, { scale: [1, 3, 1] });
    expect(await hits([a, cube("B", 1.9)])).toHaveLength(1);
  });
});

describe("owner", () => {
  it("looks on its own node, then up the ancestors", async () => {
    const w = await world([
      {
        name: "Ball",
        scripts: [{ type: "Ball" }],
        children: [collider("Hit", [0, 0, 0])],
      },
      { name: "Own", scripts: [{ type: "Ball" }, { type: "Collider" }] },
    ]);
    const [child, own] = w.all(Collider);
    expect(child.owner(Ball)).toBe(w.all(Ball)[0]);
    expect(own.owner(Ball)).toBe(w.all(Ball)[1]);
    expect(own.owner(class Other extends Script {})).toBeUndefined();
  });
});

describe("wireframe", () => {
  it("is a runtime child, hidden once play starts", async () => {
    const w = await world([cube("A", 0)]);
    const node = w.root.getObjectByName("A")!;
    expect(node.children).toHaveLength(1);
    expect(node.children[0].userData.runtime).toBe(true);
    expect(node.children[0].visible).toBe(false);
  });
});
