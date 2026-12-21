import { describe, expect, it } from "vite-plus/test";
import { readScene, Script, writeScene } from "@couch/engine";
import type { SceneJson } from "@couch/engine";
import { pong } from "@couch/games";
import { BoxGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial, Scene } from "three";
import type { Object3D } from "three";
import {
  addNode,
  duplicateNode,
  edit,
  getNode,
  History,
  loadError,
  moveNode,
  removeNode,
  updateNode,
} from "./doc.ts";

const shared = new MeshStandardMaterial({ color: "#ff0000" });

function box(name: string, material = new MeshStandardMaterial()): Mesh {
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
  mesh.name = name;
  return mesh;
}

// A
//   A1 (shared material)
//   A2
//     A2a
// B (shared material)
function scene(): SceneJson {
  const root = new Scene();
  const a = new Group();
  a.name = "A";
  const a2 = new Group();
  a2.name = "A2";
  a2.add(box("A2a"));
  a.add(box("A1", shared), a2);
  root.add(a, box("B", shared));
  return writeScene(root);
}

function names(objects: ReadonlyArray<Object3D>): Array<string> {
  return objects.map((o) => o.name);
}

function uuids(root: Object3D): Array<string> {
  const out: Array<string> = [];
  root.traverse((o) => out.push(o.uuid));
  return out;
}

const count = (list: unknown) => (Array.isArray(list) ? list.length : 0);

const topNames = (doc: SceneJson) => names(readScene(doc).children);

describe("edit", () => {
  it("a rename changes that name and keeps every uuid", () => {
    const before = scene();
    const after = edit(before, (root) => {
      root.children[0].name = "Renamed";
    });
    expect(uuids(readScene(after))).toEqual(uuids(readScene(before)));
    expect(JSON.parse(JSON.stringify(after).replace("Renamed", "A"))).toEqual(before);
  });

  it("leaves every other byte of Pong's scene.json unchanged", () => {
    const before = pong.scene;
    const after = edit(before, (root) => {
      root.children[0].children[0].name = "Left paddle renamed";
    });
    const text = JSON.stringify(after, null, 2);
    expect(text).toContain("Left paddle renamed");
    expect(JSON.parse(text.replace("Left paddle renamed", "Left paddle"))).toEqual(before);
    expect(text.replace("Left paddle renamed", "Left paddle")).toBe(
      JSON.stringify(before, null, 2),
    );
  });

  it("keeps a light's target uuid", () => {
    const root = new Scene();
    root.add(new DirectionalLight());
    const before = writeScene(root);
    const after = edit(before, () => {});
    expect(after).toEqual(before);
  });

  it("never changes the document it was given, userData included", () => {
    const root = new Scene();
    const node = new Group();
    node.userData.scripts = [{ type: "Collider" }];
    root.add(node);
    const before = writeScene(root);
    const snapshot = structuredClone(before);
    const after = updateNode(before, [0], (n) => {
      n.userData.scripts = [{ type: "Collider", params: { shape: "ball" } }];
    });
    expect(before).toEqual(snapshot);
    expect(after).not.toEqual(snapshot);
  });

  it("adds no runtime objects", () => {
    const before = scene();
    expect(edit(before, () => {})).toEqual(before);
  });
});

describe("getNode", () => {
  it("follows indices from the root", () => {
    const root = readScene(scene());
    expect(getNode(root, [0, 1, 0]).name).toBe("A2a");
    expect(getNode(root, [1]).name).toBe("B");
  });

  it("throws for a path that names no node", () => {
    expect(() => getNode(readScene(scene()), [0, 5])).toThrow();
  });
});

describe("addNode", () => {
  it("appends at the top level and leaves the input alone", () => {
    const before = scene();
    const { doc, path } = addNode(before, null, new Group());
    expect(path).toEqual([2]);
    expect(topNames(before)).toEqual(["A", "B"]);
    expect(readScene(doc).children).toHaveLength(3);
  });

  it("appends as the last child of a parent", () => {
    const { doc, path } = addNode(scene(), [1], new Group());
    expect(path).toEqual([1, 0]);
    expect(getNode(readScene(doc), path).type).toBe("Group");
  });

  it("a Mesh adds the object plus one geometry and one material", () => {
    const before = scene();
    const { doc } = addNode(before, null, box("New"));
    expect(count(doc.geometries)).toBe(count(before.geometries) + 1);
    expect(count(doc.materials)).toBe(count(before.materials) + 1);
  });
});

describe("removeNode", () => {
  it("removes a nested node", () => {
    const after = removeNode(scene(), [0, 0]);
    expect(names(getNode(readScene(after), [0]).children)).toEqual(["A2"]);
  });

  it("removing the parent takes the selection's path with it", () => {
    const after = removeNode(scene(), [0, 1]);
    expect(() => getNode(readScene(after), [0, 1, 0])).toThrow();
  });

  it("drops a geometry once its last user is gone", () => {
    const doc = scene();
    expect(count(doc.geometries)).toBe(3);
    const withoutB = removeNode(doc, [1]);
    expect(count(withoutB.geometries)).toBe(2);
    const withoutA = removeNode(withoutB, [0]);
    expect(count(withoutA.geometries)).toBe(0);
  });

  it("keeps a geometry another mesh still uses", () => {
    const geometry = new BoxGeometry();
    const root = new Scene();
    root.add(new Mesh(geometry), new Mesh(geometry));
    const doc = removeNode(writeScene(root), [0]);
    expect(count(doc.geometries)).toBe(1);
  });
});

describe("duplicateNode", () => {
  it("places a copy named '<name> copy' after the original with new uuids", () => {
    const before = scene();
    const { doc, path } = duplicateNode(before, [1]);
    expect(path).toEqual([2]);
    const root = readScene(doc);
    expect(names(root.children)).toEqual(["A", "B", "B copy"]);
    expect(new Set(uuids(root)).size).toBe(uuids(root).length);
  });

  it("copies the children", () => {
    const { doc, path } = duplicateNode(scene(), [0, 1]);
    expect(path).toEqual([0, 2]);
    const copy = getNode(readScene(doc), path);
    expect(copy.name).toBe("A2 copy");
    expect(names(copy.children)).toEqual(["A2a"]);
  });

  it("keeps the material shared and the geometry shared", () => {
    const before = scene();
    const { doc } = duplicateNode(before, [1]);
    expect(count(doc.materials)).toBe(count(before.materials));
    expect(count(doc.geometries)).toBe(count(before.geometries));
  });
});

describe("moveNode", () => {
  it("moves a node under another parent", () => {
    const { doc, path } = moveNode(scene(), [1], [0, 0], 0);
    expect(topNames(doc)).toEqual(["A"]);
    expect(path).toEqual([0, 0, 0]);
    expect(getNode(readScene(doc), path).name).toBe("B");
  });

  it("moves to the top level, index counted before the move", () => {
    const { doc, path } = moveNode(scene(), [0, 1, 0], null, 1);
    expect(topNames(doc)).toEqual(["A", "A2a", "B"]);
    expect(path).toEqual([1]);
  });

  it("reorders within the same parent", () => {
    const { doc, path } = moveNode(scene(), [0, 0], [0], 2);
    expect(names(getNode(readScene(doc), [0]).children)).toEqual(["A2", "A1"]);
    expect(path).toEqual([0, 1]);
  });

  it("keeps the target parent right when an earlier sibling of it moves", () => {
    const { doc, path } = moveNode(scene(), [0, 0], [0, 1], 0);
    expect(path).toEqual([0, 0, 0]);
    expect(names(getNode(readScene(doc), [0, 0]).children)).toEqual(["A1", "A2a"]);
  });

  it("refuses moving a node into its own subtree", () => {
    expect(() => moveNode(scene(), [0], [0, 1], 0)).toThrow();
    expect(() => moveNode(scene(), [0], [0], 0)).toThrow();
  });
});

describe("updateNode", () => {
  it("changes one node", () => {
    const after = updateNode(scene(), [0, 1], (node) => node.position.set(1, 2, 3));
    expect(getNode(readScene(after), [0, 1]).position.toArray()).toEqual([1, 2, 3]);
    expect(getNode(readScene(after), [0, 0]).position.toArray()).toEqual([0, 0, 0]);
  });
});

describe("History", () => {
  const a = scene();
  const b = addNode(a, null, new Group()).doc;
  const c = addNode(b, null, new Group()).doc;
  const d = addNode(a, null, new Group()).doc;

  it("walks back and forth through pushed documents", () => {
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
      history.push({ ...a, i });
    }
    let undos = 0;
    while (history.canUndo) {
      history.undo();
      undos++;
    }
    expect(undos).toBe(99);
    expect(history.current).toEqual({ ...a, i: 50 });
  });
});

function withScripts(scripts: Array<{ type: string; params?: Record<string, number> }>) {
  const root = new Scene();
  const node = new Group();
  node.name = "Arena";
  node.userData.scripts = scripts;
  root.add(node);
  return writeScene(root);
}

describe("loadError", () => {
  class Known extends Script {
    static params = { speed: 1 };
  }

  it("is null for a scene that fits its scripts", () => {
    expect(loadError(withScripts([{ type: "Known" }, { type: "Collider" }]), { Known })).toBeNull();
  });

  it("names an unknown script and its node", () => {
    expect(loadError(withScripts([{ type: "Gone" }]), { Known })).toBe(
      'Unknown script "Gone" on node "Arena"',
    );
  });

  it("names an unknown param", () => {
    expect(loadError(withScripts([{ type: "Known", params: { pace: 2 } }]), { Known })).toBe(
      'Unknown param "pace" for script "Known" on node "Arena"',
    );
  });
});
