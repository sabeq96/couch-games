import type { SceneFile, SceneNode } from "@couch/engine";

/** Where a node sits: child indices from the scene's top level, e.g. [0, 2] is the first node's third child. */
export type NodePath = Array<number>;

/** A changed scene and where the affected node now sits. */
export interface Placed {
  scene: SceneFile;
  path: NodePath;
}

function childrenOf(nodes: Array<SceneNode>, parent: NodePath): Array<SceneNode> {
  let children = nodes;
  for (const index of parent) {
    const node = children[index];
    if (node === undefined) {
      throw new Error(`no node at [${parent.join(", ")}]`);
    }
    children = node.children ?? [];
  }
  return children;
}

/** A copy of `nodes` with the child list at `parent` replaced by `change(children)`. */
function withChildren(
  nodes: Array<SceneNode>,
  parent: NodePath,
  change: (children: Array<SceneNode>) => Array<SceneNode>,
): Array<SceneNode> {
  if (parent.length === 0) {
    return change(nodes);
  }
  const [index, ...rest] = parent;
  const node = nodes[index];
  if (node === undefined) {
    throw new Error(`no node at index ${index}`);
  }
  const copy = [...nodes];
  copy[index] = { ...node, children: withChildren(node.children ?? [], rest, change) };
  return copy;
}

function edit(
  s: SceneFile,
  parent: NodePath,
  change: (children: Array<SceneNode>) => Array<SceneNode>,
): SceneFile {
  return { ...s, nodes: withChildren(s.nodes, parent, change) };
}

function split(path: NodePath) {
  const index = path.at(-1);
  if (index === undefined) {
    throw new Error("empty node path");
  }
  return { parent: path.slice(0, -1), index };
}

/** `children` with `node` inserted at `index`. */
function insert(children: Array<SceneNode>, index: number, node: SceneNode): Array<SceneNode> {
  return [...children.slice(0, index), node, ...children.slice(index)];
}

export function getNode(s: SceneFile, path: NodePath): SceneNode {
  const { parent, index } = split(path);
  const node = childrenOf(s.nodes, parent)[index];
  if (node === undefined) {
    throw new Error(`no node at [${path.join(", ")}]`);
  }
  return node;
}

/** Appends `node` as the last child of `parent` (`null` = top level). */
export function addNode(s: SceneFile, parent: NodePath | null, node: SceneNode): Placed {
  const at = parent ?? [];
  const index = childrenOf(s.nodes, at).length;
  return { scene: edit(s, at, (children) => [...children, node]), path: [...at, index] };
}

export function removeNode(s: SceneFile, path: NodePath): SceneFile {
  getNode(s, path);
  const { parent, index } = split(path);
  return edit(s, parent, (children) => children.filter((_, i) => i !== index));
}

/** Places a deep copy named "<name> copy" right after the original. */
export function duplicateNode(s: SceneFile, path: NodePath): Placed {
  const original = getNode(s, path);
  const copy = { ...structuredClone(original), name: `${original.name} copy` };
  const { parent, index } = split(path);
  return {
    scene: edit(s, parent, (children) => insert(children, index + 1, copy)),
    path: [...parent, index + 1],
  };
}

function startsWith(path: NodePath, prefix: NodePath): boolean {
  return prefix.length <= path.length && prefix.every((v, i) => path[i] === v);
}

/**
 * Moves a node to `toParent` (`null` = top level) before the child now at `index`.
 * `toParent` and `index` are read before the move, as the tree shows them.
 * Throws when `toParent` is the node itself or inside it.
 */
export function moveNode(
  s: SceneFile,
  from: NodePath,
  toParent: NodePath | null,
  index: number,
): Placed {
  const node = getNode(s, from);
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
  const removed = removeNode(s, from);
  at = Math.min(at, childrenOf(removed.nodes, target).length);
  return {
    scene: edit(removed, target, (children) => insert(children, at, node)),
    path: [...target, at],
  };
}

export function updateNode(s: SceneFile, path: NodePath, patch: Partial<SceneNode>): SceneFile {
  const node = getNode(s, path);
  const { parent, index } = split(path);
  return edit(s, parent, (children) =>
    children.map((child, i) => (i === index ? { ...node, ...patch } : child)),
  );
}

const HISTORY_LIMIT = 100;

/** Undo/redo over whole-scene snapshots, the last 100 kept. */
export class History {
  private snapshots: Array<SceneFile>;
  private index = 0;

  constructor(initial: SceneFile) {
    this.snapshots = [initial];
  }

  get current(): SceneFile {
    return this.snapshots[this.index];
  }

  get canUndo(): boolean {
    return this.index > 0;
  }

  get canRedo(): boolean {
    return this.index < this.snapshots.length - 1;
  }

  /** Records a new scene; anything that was undone can no longer be redone. */
  push(s: SceneFile): void {
    this.snapshots = [...this.snapshots.slice(0, this.index + 1), s].slice(-HISTORY_LIMIT);
    this.index = this.snapshots.length - 1;
  }

  undo(): SceneFile {
    if (this.canUndo) {
      this.index--;
    }
    return this.current;
  }

  redo(): SceneFile {
    if (this.canRedo) {
      this.index++;
    }
    return this.current;
  }
}
