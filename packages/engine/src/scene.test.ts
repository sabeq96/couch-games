import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PointLight, Scene } from "three";
import { describe, expect, it } from "vite-plus/test";
import { checkScripts, formatScene, readScene, writeScene } from "./scene.ts";
import { Script, scriptEntry } from "./script.ts";
import type { ScriptRegistry } from "./script.ts";
import { sceneOf } from "./testScene.ts";

function sample() {
  const root = new Scene();
  const group = new Group();
  group.name = "Group";
  group.position.set(1, 2, 3);
  const mesh = new Mesh(new BoxGeometry(2, 3, 4), new MeshStandardMaterial({ color: "#ff0000" }));
  mesh.name = "Box";
  mesh.position.set(0, 1, 0);
  const light = new PointLight("#00ff00", 3);
  light.name = "Lamp";
  group.add(mesh, light);
  root.add(group);
  return { root, group, mesh, light };
}

describe("writeScene and readScene", () => {
  it("round-trip types, names, uuids, positions and geometry parameters", () => {
    const { root, group, mesh, light } = sample();
    const back = readScene(writeScene(root));
    const [g] = back.children;
    expect(g).toMatchObject({ type: "Group", name: "Group", uuid: group.uuid });
    expect(g.position.toArray()).toEqual([1, 2, 3]);
    const [m, l] = g.children;
    expect(m).toMatchObject({
      type: "Mesh",
      name: "Box",
      uuid: mesh.uuid,
      geometry: { type: "BoxGeometry", parameters: { width: 2, height: 3, depth: 4 } },
    });
    expect(l).toMatchObject({ type: "PointLight", name: "Lamp", uuid: light.uuid, intensity: 3 });
  });

  it("writes one material for two meshes that share it, and reads them back sharing it", () => {
    const root = new Scene();
    const material = new MeshStandardMaterial();
    const geometry = new BoxGeometry();
    root.add(new Mesh(geometry, material), new Mesh(geometry, material));
    const json = writeScene(root);
    expect(json.materials).toHaveLength(1);
    const [a, b] = readScene(json).children;
    expect(a).toMatchObject({ material: expect.any(MeshStandardMaterial) });
    expect("material" in a && "material" in b && a.material === b.material).toBe(true);
  });

  it("skips runtime objects with their subtree, geometry and material, and puts them back", () => {
    const { root, group, mesh, light } = sample();
    const spark = new Mesh(
      new BoxGeometry(9, 9, 9),
      new MeshStandardMaterial({ color: "#123456" }),
    );
    spark.userData.runtime = true;
    spark.add(new Object3D());
    group.add(spark);
    const json = writeScene(root);
    expect(JSON.stringify(json)).not.toContain(spark.uuid);
    expect(json.geometries).toHaveLength(1);
    expect(json.materials).toHaveLength(1);
    expect(group.children).toEqual([mesh, light, spark]);
    expect(spark.parent).toBe(group);
    expect(spark.children).toHaveLength(1);
  });

  it("restores runtime objects at their old positions", () => {
    const root = new Scene();
    const [a, b, c] = ["a", "b", "c"].map((name) => {
      const o = new Object3D();
      o.name = name;
      return o;
    });
    b.userData.runtime = true;
    root.add(a, b, c);
    writeScene(root);
    expect(root.children.map((o) => o.name)).toEqual(["a", "b", "c"]);
  });

  it("readScene runs no scripts and rejects JSON without an object", () => {
    const json = sceneOf([{ name: "A", scripts: [{ type: "Nope" }] }]);
    expect(readScene(json).children[0].name).toBe("A");
    expect(() => readScene({})).toThrow("Not a Three.js scene");
    expect(() => readScene(null)).toThrow("Not a Three.js scene");
  });
});

describe("formatScene", () => {
  it("is 2-space JSON with a final newline", () => {
    const json = { object: { a: 1 } };
    expect(formatScene(json)).toBe(`{\n  "object": {\n    "a": 1\n  }\n}\n`);
  });
});

class Mover extends Script {
  static params = {
    speed: 1,
    side: { choice: ["left", "right"], value: "left" },
  };
}
const registry: ScriptRegistry = { Mover };

type Entry = { type: string; params?: Record<string, number | string> };

const check = (scripts: Array<Entry>) =>
  checkScripts(
    readScene(sceneOf([{ name: "Arena", children: [{ name: "Left", scripts }] }])),
    registry,
  );

describe("checkScripts", () => {
  it("passes known scripts and params", () => {
    expect(() => check([{ type: "Mover", params: { speed: 2, side: "right" } }])).not.toThrow();
  });

  it("names the node path of an unknown script", () => {
    expect(() => check([{ type: "Nope" }])).toThrow('Unknown script "Nope" on node "Arena/Left"');
  });

  it("names the node path of an unknown param", () => {
    expect(() => check([{ type: "Mover", params: { nope: 1 } }])).toThrow(
      'Unknown param "nope" for script "Mover" on node "Arena/Left"',
    );
  });

  it("rejects a param of the wrong type or outside its choice", () => {
    expect(() => check([{ type: "Mover", params: { speed: "fast" } }])).toThrow(/must be a number/);
    expect(() => check([{ type: "Mover", params: { side: "up" } }])).toThrow(
      /must be one of left, right/,
    );
  });
});

describe("scriptEntry", () => {
  it("leaves out params equal to their defaults", () => {
    expect(scriptEntry("Mover", Mover, { speed: 1, side: "right" })).toEqual({
      type: "Mover",
      params: { side: "right" },
    });
    expect(scriptEntry("Mover", Mover, { speed: 1, side: "left" })).toEqual({ type: "Mover" });
  });
});
