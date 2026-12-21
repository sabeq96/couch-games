import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Vector3,
} from "three";
import type { Object3D } from "three";
import { describe, expect, it } from "vite-plus/test";
import { buildScene } from "./build.ts";
import { Camera, Light, Shape } from "./builtins.ts";
import { parseScene } from "./scene.ts";
import type { SceneFile } from "./scene.ts";
import { Script, scriptOf } from "./script.ts";
import type { ScriptRegistry } from "./script.ts";

const built: Array<string> = [];

class Rec extends Script {
  static params = { speed: 1, label: "x" };
  build() {
    built.push(this.node.name);
  }
  ready() {
    throw new Error("ready must not run");
  }
  update() {
    throw new Error("update must not run");
  }
}
const scripts: ScriptRegistry = { Rec };

const scene: SceneFile = {
  version: 1,
  nodes: [
    {
      name: "Root",
      children: [
        {
          name: "A",
          script: "Rec",
          params: { speed: 3 },
          position: [1, 2, 3],
          rotation: [0, 90, 0],
          scale: [2, 2, 2],
          children: [{ name: "B", script: "Rec" }],
        },
      ],
    },
  ],
};

function only(node: Object3D | undefined): Object3D {
  expect(node?.children).toHaveLength(1);
  return node!.children[0];
}

function buildOne(script: string, params: SceneFile["nodes"][0]["params"]) {
  const { root, scripts: list } = buildScene(
    { version: 1, nodes: [{ name: "N", script, params }] },
    {},
  );
  return { node: only(root), script: list[0] };
}

describe("buildScene", () => {
  it("builds the node tree with transforms and scripts in tree order", () => {
    built.length = 0;
    const { root, scripts: list } = buildScene(scene, scripts);
    const top = only(root);
    expect(top.name).toBe("Root");
    const a = only(top);
    expect(a.name).toBe("A");
    expect(a.position.toArray()).toEqual([1, 2, 3]);
    expect(a.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(a.scale.x).toBe(2);
    const b = only(a);
    expect(list).toEqual([scriptOf(a), scriptOf(b)]);
    const rec = scriptOf(a);
    expect(rec).toBeInstanceOf(Rec);
    expect(rec?.node).toBe(a);
    expect(rec?.params).toEqual({ speed: 3, label: "x" });
    expect(scriptOf(top)).toBeUndefined();
  });

  it("calls build() in tree order and not ready() or update()", () => {
    built.length = 0;
    buildScene(scene, scripts);
    expect(built).toEqual(["A", "B"]);
  });

  it("throws when world is read outside play", () => {
    const { scripts: list } = buildScene(scene, scripts);
    expect(() => list[0].world).toThrow(/play/);
  });

  it("throws when a game script clashes with a built-in name", () => {
    expect(() => buildScene(scene, { Shape: Rec })).toThrow(/Shape/);
    expect(() => parseScene(scene, { Shape: Rec })).toThrow(/Shape/);
  });
});

describe("parseScene", () => {
  it("accepts built-in script names", () => {
    const json = { version: 1, nodes: [{ name: "Floor", script: "Shape", params: { width: 2 } }] };
    expect(parseScene(json, scripts)).toEqual(json);
  });
});

describe("built-in scripts", () => {
  it("Shape adds a mesh of its shape, size and colour", () => {
    const { node, script } = buildOne("Shape", { shape: "box", width: 2, color: "#ff0000" });
    expect(script).toBeInstanceOf(Shape);
    const mesh = only(node);
    expect(mesh).toBeInstanceOf(Mesh);
    expect(mesh).toMatchObject({
      geometry: expect.any(BoxGeometry),
      material: expect.any(MeshStandardMaterial),
    });
    expect(mesh).toMatchObject({
      geometry: { parameters: { width: 2 } },
      material: { color: { r: 1, g: 0, b: 0 } },
    });
  });

  it("Light adds a light of its kind and intensity", () => {
    const { node, script } = buildOne("Light", { kind: "point", intensity: 3 });
    expect(script).toBeInstanceOf(Light);
    const light = only(node);
    expect(light).toBeInstanceOf(PointLight);
    expect(light).toMatchObject({ intensity: 3 });
  });

  it("a directional Light sits at its node's position", () => {
    const { root } = buildScene(
      {
        version: 1,
        nodes: [
          { name: "Key", script: "Light", params: { kind: "directional" }, position: [0, 10, 6] },
        ],
      },
      {},
    );
    root.updateMatrixWorld();
    const light = only(only(root));
    expect(light.getWorldPosition(new Vector3()).toArray()).toEqual([0, 10, 6]);
  });

  it("Camera exposes a perspective camera with its fov", () => {
    const { script } = buildOne("Camera", { fov: 70 });
    expect(script).toBeInstanceOf(Camera);
    expect(script).toMatchObject({ camera: expect.any(PerspectiveCamera) });
    expect(script).toMatchObject({ camera: { fov: 70 } });
  });
});
