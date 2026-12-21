import type { Object3D } from "three";
import { withBuiltins } from "./builtins.ts";
import { checkScripts, entriesOf, readScene } from "./scene.ts";
import { resolveParams, setScriptsOn } from "./script.ts";
import type { Script, ScriptRegistry } from "./script.ts";

/** Flags every object under `root` that is not in `known` as runtime, and adds it to `known`. */
export function markRuntime(root: Object3D, known: WeakSet<Object3D>): void {
  root.traverse((object) => {
    if (!known.has(object)) {
      object.userData.runtime = true;
      known.add(object);
    }
  });
}

/** Makes one node's scripts from its `userData.scripts` and attaches them. `registry` includes the built-ins. */
export function createScripts(node: Object3D, registry: ScriptRegistry): Array<Script> {
  const list = entriesOf(node).map(({ type, params }) => {
    const cls = registry[type];
    const script = new cls();
    script.node = node;
    script.params = resolveParams(cls, params);
    return script;
  });
  setScriptsOn(node, list);
  return list;
}

/**
 * Reads the scene, checks its scripts, then makes each node's scripts and runs their `build()`,
 * in tree order and list order. Whatever the scripts add is flagged `userData.runtime`.
 * Throws for a scene that is not Three.js JSON or names an unknown script or param.
 */
export function buildScene(json: unknown, registry: ScriptRegistry): Object3D {
  const all = withBuiltins(registry);
  const root = readScene(json);
  checkScripts(root, all);
  const known = new WeakSet<Object3D>();
  const nodes: Array<Object3D> = [];
  root.traverse((node) => {
    known.add(node);
    if (node !== root) {
      nodes.push(node); // the root carries no scripts
    }
  });
  for (const node of nodes) {
    for (const script of createScripts(node, all)) {
      script.build();
    }
  }
  markRuntime(root, known);
  return root;
}
