import { Mesh, MeshBasicMaterial, BoxGeometry } from "three";
import { describe, expect, it } from "vite-plus/test";
import { buildScene } from "./build.ts";
import { Script, scriptsOn } from "./script.ts";
import type { ScriptRegistry } from "./script.ts";
import { sceneOf } from "./testScene.ts";

const built: Array<string> = [];

class A extends Script {
  static params = { speed: 1, label: "x" };
  build() {
    built.push(`A ${this.node.name}`);
  }
}

class B extends Script {
  seen: A | undefined;
  build() {
    built.push(`B ${this.node.name}`);
    this.seen = this.get(A);
  }
  ready() {
    throw new Error("ready must not run");
  }
  update() {
    throw new Error("update must not run");
  }
}

class Adder extends Script {
  build() {
    this.node.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  }
}

const scripts: ScriptRegistry = { A, B, Adder };

const nested = (script: { type: string; params?: Record<string, number> }) =>
  sceneOf([{ name: "Arena", children: [{ name: "Left", scripts: [script] }] }]);

describe("buildScene", () => {
  it("builds each node's scripts in list order, nodes in tree order, with params", () => {
    built.length = 0;
    const root = buildScene(
      sceneOf([
        {
          name: "Top",
          scripts: [{ type: "A", params: { speed: 3 } }, { type: "B" }],
          position: [1, 2, 3],
          children: [{ name: "Inner", scripts: [{ type: "A" }] }],
        },
      ]),
      scripts,
    );
    expect(built).toEqual(["A Top", "B Top", "A Inner"]);
    const [top] = root.children;
    expect(top.position.toArray()).toEqual([1, 2, 3]);
    const [a, b] = scriptsOn(top);
    expect(a).toBeInstanceOf(A);
    expect(a.params).toEqual({ speed: 3, label: "x" });
    expect(a.node).toBe(top);
    expect(b).toBeInstanceOf(B);
  });

  it("lets a script find its sibling with get()", () => {
    const root = buildScene(
      sceneOf([{ name: "N", scripts: [{ type: "A" }, { type: "B" }] }]),
      scripts,
    );
    const [a, b] = scriptsOn(root.children[0]);
    expect(b).toMatchObject({ seen: a });
    expect(a.get(B)).toBe(b);
    expect(b.get(Adder)).toBeUndefined();
  });

  it("flags what build() adds as runtime, and not the parsed nodes", () => {
    const root = buildScene(
      sceneOf([{ name: "N", scripts: [{ type: "Adder" }], children: [{ name: "Kid" }] }]),
      scripts,
    );
    const [n] = root.children;
    expect(n.userData.runtime).toBeUndefined();
    expect(n.children[0].userData.runtime).toBeUndefined();
    const [, mesh] = n.children;
    expect(mesh.userData.runtime).toBe(true);
  });

  it("throws when world is read outside play", () => {
    const root = buildScene(sceneOf([{ name: "N", scripts: [{ type: "A" }] }]), scripts);
    expect(() => scriptsOn(root.children[0])[0].world).toThrow(/play/);
  });

  it("names the node of an unknown script or param", () => {
    expect(() => buildScene(nested({ type: "Nope" }), scripts)).toThrow(
      'Unknown script "Nope" on node "Arena/Left"',
    );
    expect(() => buildScene(nested({ type: "A", params: { nope: 1 } }), scripts)).toThrow(
      'Unknown param "nope" for script "A" on node "Arena/Left"',
    );
  });

  it("throws when a game script clashes with a built-in name", () => {
    expect(() => buildScene(sceneOf([]), { Collider: A })).toThrow(/Collider/);
  });

  it("knows the Collider built-in", () => {
    const root = buildScene(sceneOf([{ name: "H", scripts: [{ type: "Collider" }] }]), {});
    expect(scriptsOn(root.children[0])).toHaveLength(1);
  });
});
