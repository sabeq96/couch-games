import { Object3D, Scene } from "three";
import { writeScene } from "./scene.ts";
import type { SceneJson } from "./scene.ts";
import type { ScriptEntry } from "./script.ts";

/** A node for tests: an `Object3D` with scripts, a transform (rotation in radians) and children. */
export interface NodeSpec {
  name: string;
  /** The object to use instead of a plain `Object3D`, e.g. a camera. */
  object?: Object3D;
  scripts?: Array<ScriptEntry>;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  children?: Array<NodeSpec>;
}

function make(spec: NodeSpec): Object3D {
  const node = spec.object ?? new Object3D();
  node.name = spec.name;
  if (spec.scripts) {
    node.userData.scripts = spec.scripts;
  }
  node.position.fromArray(spec.position ?? [0, 0, 0]);
  node.rotation.set(...(spec.rotation ?? [0, 0, 0]));
  node.scale.fromArray(spec.scale ?? [1, 1, 1]);
  for (const child of spec.children ?? []) {
    node.add(make(child));
  }
  return node;
}

/** Three.js JSON for a scene of these nodes. */
export function sceneOf(nodes: Array<NodeSpec>): SceneJson {
  const scene = new Scene();
  scene.add(...nodes.map(make));
  return writeScene(scene);
}
