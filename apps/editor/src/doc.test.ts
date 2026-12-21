import { describe, expect, it } from "vite-plus/test";
import type { SceneFile, SceneNode } from "@couch/engine";
import {
  addNode,
  duplicateNode,
  getNode,
  History,
  moveNode,
  removeNode,
  updateNode,
} from "./doc.ts";

// A
//   A1
//   A2
//     A2a
// B
function scene(): SceneFile {
  return {
    version: 1,
    nodes: [
      {
        name: "A",
        children: [{ name: "A1" }, { name: "A2", children: [{ name: "A2a" }] }],
      },
      { name: "B" },
    ],
  };
}

function names(nodes: Array<SceneNode> | undefined): Array<string> {
  return (nodes ?? []).map((node) => node.name);
}

describe("getNode", () => {
  it("follows indices from the top level", () => {
    expect(getNode(scene(), [0, 1, 0]).name).toBe("A2a");
    expect(getNode(scene(), [1]).name).toBe("B");
  });

  it("throws for a path that names no node", () => {
    expect(() => getNode(scene(), [0, 5])).toThrow();
  });
});

describe("addNode", () => {
  it("appends at the top level", () => {
    const before = scene();
    const { scene: after, path } = addNode(before, null, { name: "C" });
    expect(path).toEqual([2]);
    expect(names(after.nodes)).toEqual(["A", "B", "C"]);
    expect(names(before.nodes)).toEqual(["A", "B"]);
  });

  it("appends as the last child of a parent, even one without children", () => {
    const { scene: after, path } = addNode(scene(), [1], { name: "B1" });
    expect(path).toEqual([1, 0]);
    expect(getNode(after, path).name).toBe("B1");
  });
});

describe("removeNode", () => {
  it("removes a nested node and leaves the input alone", () => {
    const before = scene();
    const after = removeNode(before, [0, 0]);
    expect(names(getNode(after, [0]).children)).toEqual(["A2"]);
    expect(names(getNode(before, [0]).children)).toEqual(["A1", "A2"]);
  });

  it("removing the selected path's parent takes the selection with it", () => {
    const selected = [0, 1, 0];
    const after = removeNode(scene(), [0, 1]);
    expect(() => getNode(after, selected)).toThrow();
    expect(names(getNode(after, [0]).children)).toEqual(["A1"]);
  });
});

describe("duplicateNode", () => {
  it("places a copy named '<name> copy' after the original", () => {
    const { scene: after, path } = duplicateNode(scene(), [1]);
    expect(path).toEqual([2]);
    expect(names(after.nodes)).toEqual(["A", "B", "B copy"]);
  });

  it("copies the children", () => {
    const { scene: after, path } = duplicateNode(scene(), [0, 1]);
    expect(path).toEqual([0, 2]);
    const copy = getNode(after, path);
    expect(copy.name).toBe("A2 copy");
    expect(names(copy.children)).toEqual(["A2a"]);
    expect(copy.children).not.toBe(getNode(after, [0, 1]).children);
  });
});

describe("moveNode", () => {
  it("moves a node under another parent", () => {
    const { scene: after, path } = moveNode(scene(), [1], [0, 0], 0);
    expect(names(after.nodes)).toEqual(["A"]);
    expect(path).toEqual([0, 0, 0]);
    expect(getNode(after, path).name).toBe("B");
  });

  it("moves to the top level, index counted before the move", () => {
    const { scene: after, path } = moveNode(scene(), [0, 1, 0], null, 1);
    expect(names(after.nodes)).toEqual(["A", "A2a", "B"]);
    expect(path).toEqual([1]);
  });

  it("reorders within the same parent", () => {
    const { scene: after, path } = moveNode(scene(), [0, 0], [0], 2);
    expect(names(getNode(after, [0]).children)).toEqual(["A2", "A1"]);
    expect(path).toEqual([0, 1]);
  });

  it("keeps the target parent right when an earlier sibling of it moves", () => {
    const { scene: after, path } = moveNode(scene(), [0, 0], [0, 1], 0);
    expect(path).toEqual([0, 0, 0]);
    expect(names(getNode(after, [0, 0]).children)).toEqual(["A1", "A2a"]);
  });

  it("refuses moving a node into its own subtree", () => {
    expect(() => moveNode(scene(), [0], [0, 1], 0)).toThrow();
    expect(() => moveNode(scene(), [0], [0], 0)).toThrow();
  });
});

describe("updateNode", () => {
  it("merges the patch into one node", () => {
    const before = scene();
    const after = updateNode(before, [0, 1], { position: [1, 2, 3] });
    expect(getNode(after, [0, 1])).toEqual({
      name: "A2",
      position: [1, 2, 3],
      children: [{ name: "A2a" }],
    });
    expect(getNode(before, [0, 1]).position).toBeUndefined();
  });
});

describe("History", () => {
  const a = scene();
  const b = addNode(a, null, { name: "b" }).scene;
  const c = addNode(b, null, { name: "c" }).scene;
  const d = addNode(a, null, { name: "d" }).scene;

  it("walks back and forth through pushed scenes", () => {
    const history = new History(a);
    expect(history.canUndo).toBe(false);
    for (const next of [b, c]) {
      history.push(next);
    }
    expect(history.current).toBe(c);
    expect(history.undo()).toBe(b);
    expect(history.undo()).toBe(a);
    expect(history.canUndo).toBe(false);
    expect(history.undo()).toBe(a);
    expect(history.redo()).toBe(b);
    expect(history.redo()).toBe(c);
    expect(history.canRedo).toBe(false);
    expect(history.redo()).toBe(c);
  });

  it("drops the redo branch on push after undo", () => {
    const history = new History(a);
    for (const next of [b, c]) {
      history.push(next);
    }
    history.undo();
    history.undo();
    history.push(d);
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toBe(a);
    expect(history.redo()).toBe(d);
  });

  it("keeps the last 100 snapshots", () => {
    const history = new History(a);
    for (let i = 0; i < 150; i++) {
      history.push(addNode(a, null, { name: `n${i}` }).scene);
    }
    let undos = 0;
    while (history.canUndo) {
      history.undo();
      undos++;
    }
    expect(undos).toBe(99);
    expect(names(history.current.nodes).at(-1)).toBe("n50");
  });
});
