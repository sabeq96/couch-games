import { describe, expect, it } from "vite-plus/test";
import { buildScene, Script } from "@couch/engine";
import type { SceneFile } from "@couch/engine";
import { Object3D } from "three";
import { tagPaths } from "./viewport.ts";

/** Adds two visual children in build(), ahead of the node's scene children. */
class Fancy extends Script {
  build() {
    this.node.add(new Object3D(), new Object3D());
  }
}

const scene: SceneFile = {
  version: 1,
  nodes: [
    {
      name: "A",
      script: "Fancy",
      children: [{ name: "A0" }, { name: "A1", script: "Fancy", children: [{ name: "A10" }] }],
    },
    { name: "B" },
  ],
};

describe("tagPaths", () => {
  it("tags each built node with its scene path, skipping what build() added", () => {
    const { root } = buildScene(scene, { Fancy });
    tagPaths(root, scene.nodes);
    const tagged: Array<string> = [];
    root.traverse((o) => {
      if (o.userData.path !== undefined) {
        tagged.push(`${o.name}=${String(o.userData.path)}`);
      }
    });
    expect(tagged).toEqual(["A=0", "A0=0,0", "A1=0,1", "A10=0,1,0", "B=1"]);
  });
});
