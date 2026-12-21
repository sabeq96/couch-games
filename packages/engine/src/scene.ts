import { ObjectLoader } from "three";
import type { Object3D } from "three";
import type { ScriptEntry, ScriptRegistry } from "./script.ts";

/** Three.js's own JSON for an object tree: the output of `Object3D.toJSON()`. */
// Three.js types its JSON per class; a scene file is read without knowing which classes it holds.
// oxlint-disable-next-line quality/no-unsafe-dictionary-type
export type SceneJson = { object: Record<string, unknown> } & Record<string, unknown>;

/** The scripts listed in `node.userData.scripts`; nothing for a node with none. */
export function entriesOf(node: Object3D): Array<ScriptEntry> {
  const list: unknown = node.userData.scripts;
  if (!Array.isArray(list)) {
    return [];
  }
  // Only a scene file or the editor writes `userData.scripts`, always as `ScriptEntry`s.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return list as Array<ScriptEntry>;
}

/** Turns Three.js JSON into an object tree. Runs no scripts. Throws `Not a Three.js scene` without an `object`. */
export function readScene(json: unknown): Object3D {
  if (typeof json !== "object" || json === null || !("object" in json) || !json.object) {
    throw new Error("Not a Three.js scene");
  }
  return new ObjectLoader().parse(json);
}

/** `root.toJSON()` without the objects scripts added (`userData.runtime`) or their subtrees. */
export function writeScene(root: Object3D): SceneJson {
  root.updateMatrixWorld(true); // `toJSON` saves each node's matrix, which only updates on request
  const skipped: Array<{ parent: Object3D; child: Object3D; index: number }> = [];
  root.traverse((child) => {
    if (child.userData.runtime === true && child.parent !== null) {
      const { parent } = child;
      skipped.push({ parent, child, index: parent.children.indexOf(child) });
    }
  });
  // Detach from the last so earlier indexes hold; reattach from the first.
  for (let i = skipped.length - 1; i >= 0; i--) {
    skipped[i].child.removeFromParent();
  }
  const json = root.toJSON();
  for (const { parent, child, index } of skipped) {
    parent.children.splice(index, 0, child);
    child.parent = parent;
  }
  return { ...json, object: { ...json.object } };
}

/** Stable text for a scene file: 2-space indent and a final newline. */
export function formatScene(json: SceneJson): string {
  return JSON.stringify(json, null, 2) + "\n";
}

/**
 * Throws `Unknown script "X" on node "Path/To/Node"` or `Unknown param "p" for script "X" on node "…"`
 * for a node whose scripts don't match `registry` (which must include the built-ins).
 * A node's path is the names from the root's child down, joined by `/`.
 */
export function checkScripts(root: Object3D, registry: ScriptRegistry): void {
  const check = (node: Object3D, path: string) => {
    for (const { type, params } of entriesOf(node)) {
      if (!Object.hasOwn(registry, type)) {
        throw new Error(`Unknown script "${type}" on node "${path}"`);
      }
      for (const [key, value] of Object.entries(params ?? {})) {
        if (!Object.hasOwn(registry[type].params, key)) {
          throw new Error(`Unknown param "${key}" for script "${type}" on node "${path}"`);
        }
        const expected = registry[type].params[key];
        const ok =
          typeof expected === "object"
            ? typeof value === "string" && expected.choice.includes(value)
            : typeof value === typeof expected;
        if (!ok) {
          const want =
            typeof expected === "object"
              ? `one of ${expected.choice.join(", ")}`
              : `a ${typeof expected}`;
          throw new Error(`Param "${key}" for script "${type}" on node "${path}" must be ${want}`);
        }
      }
    }
    for (const child of node.children) {
      check(child, path ? `${path}/${child.name}` : child.name);
    }
  };
  for (const child of root.children) {
    check(child, child.name);
  }
}
