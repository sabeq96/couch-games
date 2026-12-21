import { MathUtils, Object3D } from "three";
import type { SceneFile, SceneNode } from "./scene.ts";
import type { Script, ScriptRegistry } from "./script.ts";
import { withBuiltins } from "./builtins.ts";
import { resolveParams } from "./script.ts";

export interface BuiltScene {
  root: Object3D;
  /** Every node's script, in tree order. */
  scripts: Array<Script>;
}

/** Makes one node (and its children) under `parent`, running `build()`; pushes the scripts to `out`. `registry` already includes the built-ins. */
export function buildNode(
  spec: SceneNode,
  parent: Object3D,
  registry: ScriptRegistry,
  out: Array<Script>,
) {
  const node = new Object3D();
  node.name = spec.name;
  node.position.fromArray(spec.position ?? [0, 0, 0]);
  const [x, y, z] = (spec.rotation ?? [0, 0, 0]).map((deg) => MathUtils.degToRad(deg));
  node.rotation.set(x, y, z);
  node.scale.fromArray(spec.scale ?? [1, 1, 1]);
  parent.add(node);
  if (spec.script !== undefined) {
    const cls = registry[spec.script];
    const script = new cls();
    script.node = node;
    script.params = resolveParams(cls, spec.params);
    node.userData.script = script;
    script.build();
    out.push(script);
  }
  for (const child of spec.children ?? []) {
    buildNode(child, node, registry, out);
  }
}

/** Makes the scene's node tree under a fresh root and runs each script's `build()`, in tree order. */
export function buildScene(scene: SceneFile, registry: ScriptRegistry): BuiltScene {
  const scripts = withBuiltins(registry);
  const root = new Object3D();
  const out: Array<Script> = [];
  for (const spec of scene.nodes) {
    buildNode(spec, root, scripts, out);
  }
  return { root, scripts: out };
}
