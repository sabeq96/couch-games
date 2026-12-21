import { withBuiltins } from "./builtins.ts";
import { resolveParams } from "./script.ts";
import type { ParamDefault, ParamValue, ScriptRegistry } from "./script.ts";

export type Vec3 = [number, number, number];
export interface SceneNode {
  name: string;
  script?: string;
  params?: Record<string, ParamValue>;
  position?: Vec3;
  rotation?: Vec3; // degrees
  scale?: Vec3;
  children?: Array<SceneNode>;
}
export interface SceneFile {
  version: 1;
  nodes: Array<SceneNode>;
}

/** A scene file that does not match its scripts. `path` names the node, e.g. "Pong/Left paddle". */
export class SceneError extends Error {
  readonly path: string;
  constructor(path: string, message: string) {
    super(path ? `${path}: ${message}` : message);
    this.name = "SceneError";
    this.path = path;
  }
}

function readParam(
  path: string,
  key: string,
  def: ParamDefault | undefined,
  value: unknown,
): ParamValue {
  if (def === undefined) {
    throw new SceneError(path, `unknown param "${key}"`);
  }
  if (typeof def === "object") {
    if (typeof value === "string" && def.choice.includes(value)) {
      return value;
    }
    throw new SceneError(path, `param "${key}" must be one of ${def.choice.join(", ")}`);
  }
  if (typeof def === "number" && typeof value === "number") {
    return value;
  }
  if (typeof def === "string" && typeof value === "string") {
    return value;
  }
  if (typeof def === "boolean" && typeof value === "boolean") {
    return value;
  }
  throw new SceneError(path, `param "${key}" must be a ${typeof def}`);
}

function readVec3(path: string, key: string, value: unknown): Vec3 {
  const items: Array<unknown> = Array.isArray(value) ? value : [];
  const [x, y, z] = items;
  if (
    items.length === 3 &&
    typeof x === "number" &&
    typeof y === "number" &&
    typeof z === "number"
  ) {
    return [x, y, z];
  }
  throw new SceneError(path, `${key} must be three numbers`);
}

function readNode(
  raw: unknown,
  parentPath: string,
  index: number,
  scripts: ScriptRegistry,
): SceneNode {
  const at = parentPath ? `${parentPath}/` : "";
  if (typeof raw !== "object" || raw === null || !("name" in raw) || typeof raw.name !== "string") {
    throw new SceneError(`${at}#${index}`, "node needs a string name");
  }
  const path = at + raw.name;
  const node: SceneNode = { name: raw.name };
  let declared: Record<string, ParamDefault> = {};
  if ("script" in raw && raw.script !== undefined) {
    const script = raw.script;
    if (typeof script !== "string" || !Object.hasOwn(scripts, script)) {
      throw new SceneError(path, `unknown script "${String(script)}"`);
    }
    node.script = script;
    declared = scripts[script].params;
  }
  if ("params" in raw && raw.params !== undefined) {
    if (typeof raw.params !== "object" || raw.params === null || Array.isArray(raw.params)) {
      throw new SceneError(path, "params must be an object");
    }
    const params: Record<string, ParamValue> = {};
    for (const [key, value] of Object.entries(raw.params)) {
      params[key] = readParam(
        path,
        key,
        Object.hasOwn(declared, key) ? declared[key] : undefined,
        value,
      );
    }
    node.params = params;
  }
  if ("position" in raw && raw.position !== undefined) {
    node.position = readVec3(path, "position", raw.position);
  }
  if ("rotation" in raw && raw.rotation !== undefined) {
    node.rotation = readVec3(path, "rotation", raw.rotation);
  }
  if ("scale" in raw && raw.scale !== undefined) {
    node.scale = readVec3(path, "scale", raw.scale);
  }
  if ("children" in raw && raw.children !== undefined) {
    if (!Array.isArray(raw.children)) {
      throw new SceneError(path, "children must be an array");
    }
    const children: Array<unknown> = raw.children;
    node.children = children.map((child, i) => readNode(child, path, i, scripts));
  }
  return node;
}

/** Checks a scene file against the game's scripts. Throws `SceneError` naming the bad node. */
export function parseScene(json: unknown, registry: ScriptRegistry): SceneFile {
  const scripts = withBuiltins(registry);
  if (typeof json !== "object" || json === null || !("version" in json) || json.version !== 1) {
    throw new SceneError("", "scene version must be 1");
  }
  if (!("nodes" in json) || !Array.isArray(json.nodes)) {
    throw new SceneError("", "scene nodes must be an array");
  }
  const nodes: Array<unknown> = json.nodes;
  return { version: 1, nodes: nodes.map((node, i) => readNode(node, "", i, scripts)) };
}

function isAll(vec: Vec3 | undefined, n: number): boolean {
  return vec === undefined || vec.every((v) => v === n);
}

function formatNode(node: SceneNode, scripts: ScriptRegistry): SceneNode {
  const out: SceneNode = { name: node.name };
  if (node.script !== undefined) {
    out.script = node.script;
  }
  const cls =
    node.script !== undefined && Object.hasOwn(scripts, node.script)
      ? scripts[node.script]
      : undefined;
  const defaults = cls ? resolveParams(cls) : {};
  const params = Object.entries(node.params ?? {}).filter(
    ([key, value]) => defaults[key] !== value,
  );
  if (params.length > 0) {
    out.params = Object.fromEntries(params);
  }
  if (!isAll(node.position, 0)) {
    out.position = node.position;
  }
  if (!isAll(node.rotation, 0)) {
    out.rotation = node.rotation;
  }
  if (!isAll(node.scale, 1)) {
    out.scale = node.scale;
  }
  if (node.children?.length) {
    out.children = node.children.map((child) => formatNode(child, scripts));
  }
  return out;
}

/** Stable text for a scene file: 2-space indent, fixed key order, defaults left out. */
export function formatScene(scene: SceneFile, registry: ScriptRegistry): string {
  const scripts = withBuiltins(registry);
  const nodes = scene.nodes.map((node) => formatNode(node, scripts));
  const text = JSON.stringify({ version: scene.version, nodes }, null, 2);
  // Number-only arrays (vectors) on one line. JSON strings never hold a raw newline,
  // so only real arrays match.
  const vector = /\[\n\s*(-?[\d.eE+-]+(?:,\n\s*-?[\d.eE+-]+)*)\n\s*\]/g;
  return (
    text.replaceAll(vector, (_, items: string) => `[${items.split(/,\n\s*/).join(", ")}]`) + "\n"
  );
}
