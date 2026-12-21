import { checkScripts, readScene, withBuiltins, writeScene } from "@couch/engine";
import type { SceneJson, ScriptRegistry } from "@couch/engine";
import type { Object3D } from "three";

/** Where a node sits: child indices from the scene root, e.g. [0, 2] is the first child's third child. */
export type NodePath = Array<number>;

/** A changed document and where the affected node now sits. */
export interface Placed {
  doc: SceneJson;
  path: NodePath;
}

/** The uuid of each light's `target`, by light uuid: `ObjectLoader` gives the target a new one on every read. */
function targetUuids(doc: SceneJson): Map<string, string> {
  const found = new Map<string, string>();
  const visit = (object: unknown) => {
    if (typeof object !== "object" || object === null) {
      return;
    }
    if ("uuid" in object && "target" in object) {
      const { uuid, target } = object;
      if (typeof uuid === "string" && typeof target === "string") {
        found.set(uuid, target);
      }
    }
    if ("children" in object && Array.isArray(object.children)) {
      object.children.forEach(visit);
    }
  };
  visit(doc.object);
  return found;
}

/**
 * Reads `doc`, lets `change` alter the tree, and writes it back. Everything `change` leaves alone
 * is written as it was, light targets included.
 */
export function edit(doc: SceneJson, change: (root: Object3D) => void): SceneJson {
  // `ObjectLoader` keeps references into its input (`userData`): read a copy so `doc` stays as it was.
  const root = readScene(structuredClone(doc));
  const targets = targetUuids(doc);
  root.traverse((object) => {
    const uuid = targets.get(object.uuid);
    if (uuid !== undefined && "target" in object && isObject3D(object.target)) {
      object.target.uuid = uuid;
    }
  });
  change(root);
  return writeScene(root);
}

function isObject3D(value: unknown): value is Object3D {
  return typeof value === "object" && value !== null && "isObject3D" in value;
}

/** An error's message, or its text when it is not an `Error`. */
export function messageOf(error: unknown): string {
  return typeof error === "object" && error !== null && "message" in error
    ? String(error.message)
    : String(error);
}

/** Why a document can't be shown (the red banner's text), or `null` when it can. */
export function loadError(doc: SceneJson, scripts: ScriptRegistry): string | null {
  try {
    checkScripts(readScene(doc), withBuiltins(scripts));
    return null;
  } catch (error) {
    return messageOf(error);
  }
}

/** The object at `path` under `root`. Throws when there is none. */
export function getNode(root: Object3D, path: NodePath): Object3D {
  let node = root;
  for (const index of path) {
    const child = node.children[index];
    if (child === undefined) {
      throw new Error(`no node at [${path.join(", ")}]`);
    }
    node = child;
  }
  return node;
}

function split(path: NodePath) {
  const index = path.at(-1);
  if (index === undefined) {
    throw new Error("empty node path");
  }
  return { parent: path.slice(0, -1), index };
}

function insert(parent: Object3D, index: number, node: Object3D): void {
  node.removeFromParent();
  parent.children.splice(index, 0, node);
  node.parent = parent;
}

/** Appends `node` as the last child of `parent` (`null` = the root). */
export function addNode(doc: SceneJson, parent: NodePath | null, node: Object3D): Placed {
  const at = parent ?? [];
  let index = 0;
  const next = edit(doc, (root) => {
    const to = getNode(root, at);
    index = to.children.length;
    insert(to, index, node);
  });
  return { doc: next, path: [...at, index] };
}

export function removeNode(doc: SceneJson, path: NodePath): SceneJson {
  return edit(doc, (root) => getNode(root, path).removeFromParent());
}

/** Places a copy named "<name> copy" right after the original. It has new uuids and shares geometry and material. */
export function duplicateNode(doc: SceneJson, path: NodePath): Placed {
  const { parent, index } = split(path);
  const next = edit(doc, (root) => {
    const original = getNode(root, path);
    const copy = original.clone();
    copy.name = `${original.name} copy`;
    insert(getNode(root, parent), index + 1, copy);
  });
  return { doc: next, path: [...parent, index + 1] };
}

function startsWith(path: NodePath, prefix: NodePath): boolean {
  return prefix.length <= path.length && prefix.every((v, i) => path[i] === v);
}

/**
 * Moves a node to `toParent` (`null` = the root) before the child now at `index`.
 * `toParent` and `index` are read before the move, as the tree shows them.
 * Throws when `toParent` is the node itself or inside it.
 */
export function moveNode(
  doc: SceneJson,
  from: NodePath,
  toParent: NodePath | null,
  index: number,
): Placed {
  const target = [...(toParent ?? [])];
  if (startsWith(target, from)) {
    throw new Error("cannot move a node into itself");
  }
  const { parent: fromParent, index: fromIndex } = split(from);
  const depth = fromParent.length;
  // Taking the node out shifts its later siblings (and everything under them) up by one.
  let at = index;
  if (target.length === depth && startsWith(target, fromParent) && fromIndex < index) {
    at--;
  } else if (target.length > depth && startsWith(target, fromParent) && fromIndex < target[depth]) {
    target[depth]--;
  }
  const next = edit(doc, (root) => {
    const node = getNode(root, from);
    node.removeFromParent();
    const to = getNode(root, target);
    at = Math.min(at, to.children.length);
    insert(to, at, node);
  });
  return { doc: next, path: [...target, at] };
}

/** Lets `change` alter the object at `path`. */
export function updateNode(
  doc: SceneJson,
  path: NodePath,
  change: (node: Object3D) => void,
): SceneJson {
  return edit(doc, (root) => change(getNode(root, path)));
}

const HISTORY_LIMIT = 100;

/** Undo/redo over whole-document snapshots, the last 100 kept. */
export class History {
  private snapshots: Array<SceneJson>;
  private index = 0;

  constructor(initial: SceneJson) {
    this.snapshots = [initial];
  }

  get current(): SceneJson {
    return this.snapshots[this.index];
  }

  get canUndo(): boolean {
    return this.index > 0;
  }

  get canRedo(): boolean {
    return this.index < this.snapshots.length - 1;
  }

  /** Records a new document; anything that was undone can no longer be redone. */
  push(doc: SceneJson): void {
    this.snapshots = [...this.snapshots.slice(0, this.index + 1), doc].slice(-HISTORY_LIMIT);
    this.index = this.snapshots.length - 1;
  }

  undo(): SceneJson {
    if (this.canUndo) {
      this.index--;
    }
    return this.current;
  }

  redo(): SceneJson {
    if (this.canRedo) {
      this.index++;
    }
    return this.current;
  }
}
