import { describe, expect, it } from "vite-plus/test";
import { buildScene, Script, writeScene } from "@couch/engine";
import { Group, Object3D, Scene } from "three";
import { findNode, pathOf } from "./viewport.ts";

/** Adds two visual children in build(), after the node's scene children. */
class Fancy extends Script {
  build() {
    this.node.add(new Object3D(), new Object3D());
  }
}

function named(name: string, ...children: Array<Object3D>): Group {
  const group = new Group();
  group.name = name;
  group.add(...children);
  return group;
}

function built() {
  const a = named("A", named("A0"), named("A1", named("A10")));
  a.userData.scripts = [{ type: "Fancy" }];
  a.children[1].userData.scripts = [{ type: "Fancy" }];
  const root = new Scene();
  root.add(a, named("B"));
  return buildScene(writeScene(root), { Fancy });
}

describe("pathOf", () => {
  it("numbers nodes among the saved children, skipping what build() added", () => {
    const root = built();
    const paths: Array<string> = [];
    root.traverse((o) => {
      if (o.userData.runtime !== true && o !== root) {
        paths.push(`${o.name}=${String(pathOf(root, o))}`);
      }
    });
    expect(paths).toEqual(["A=0", "A0=0,0", "A1=0,1", "A10=0,1,0", "B=1"]);
  });

  it("resolves a runtime object to its nearest saved ancestor", () => {
    const root = built();
    const a = root.children[0];
    const runtime = a.children.find((c) => c.userData.runtime === true)!;
    expect(runtime.userData.runtime).toBe(true);
    expect(pathOf(root, runtime)).toEqual([0]);
    const deep = new Object3D();
    deep.userData.runtime = true;
    runtime.add(deep);
    expect(pathOf(root, deep)).toEqual([0]);
  });
});

describe("findNode", () => {
  it("finds the saved node at a path", () => {
    const root = built();
    expect(findNode(root, [0, 1, 0])?.name).toBe("A10");
    expect(findNode(root, [1])?.name).toBe("B");
    expect(findNode(root, [5])).toBeUndefined();
  });
});
