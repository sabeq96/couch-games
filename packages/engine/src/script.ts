import type { Object3D } from "three";
import type { World } from "./world.ts";

export type ParamValue = number | string | boolean;
/** A param's default. Its type sets the param's type; a string starting `#` is a colour. */
export type ParamDefault = ParamValue | { choice: ReadonlyArray<string>; value: string };

/** Behaviour attached to one node. Every lifecycle method is a no-op unless overridden. */
export abstract class Script<P = Record<string, ParamValue>> {
  static params: Record<string, ParamDefault> = {};
  node!: Object3D;
  params!: P;
  #world: World | undefined;

  /** The world this script plays in. Throws outside play mode (e.g. in the editor). */
  get world(): World {
    if (this.#world === undefined) {
      throw new Error("script.world is only available in play mode");
    }
    return this.#world;
  }

  /** Engine-internal: the world calls this when play starts. */
  attachWorld(world: World): void {
    this.#world = world;
  }

  /** A sibling script of `cls` on the same node, if there is one. */
  get<T extends Script>(cls: abstract new () => T): T | undefined {
    for (const script of scriptsOn(this.node)) {
      // Finding a sibling by class is a subclass test; scripts may extend abstract bases.
      // oxlint-disable-next-line @nkzw/no-instanceof
      if (script instanceof cls) {
        return script;
      }
    }
    return undefined;
  }

  /** Makes the node's visuals from its params. Runs in the editor too. */
  build(): void {}
  /** Play only: once, after every node in the scene is built. */
  ready(): void {}
  /** Play only: once per frame, after systems. */
  update(_dt: number): void {}
  /** Play only: frees what `ready()` made. */
  destroy(): void {}
}

export type ScriptClass = (new () => Script) & { params: Record<string, ParamDefault> };
export type ScriptRegistry = Record<string, ScriptClass>;

/** The script's defaults (a choice gives its `value`) with `overrides` on top. */
export function resolveParams(cls: ScriptClass, overrides: Record<string, ParamValue> = {}) {
  const defaults = Object.entries(cls.params).map(([key, def]): [string, ParamValue] => [
    key,
    typeof def === "object" ? def.value : def,
  ]);
  return { ...Object.fromEntries(defaults), ...overrides };
}

/** One script on a node, as saved in `node.userData.scripts`. `params` holds only what differs from the defaults. */
export interface ScriptEntry {
  type: string;
  params?: Record<string, ParamValue>;
}

/** The entry for a script of class `cls`: `params` without the values that equal the defaults. */
export function scriptEntry(
  type: string,
  cls: ScriptClass,
  params: Record<string, ParamValue> = {},
): ScriptEntry {
  const defaults = resolveParams(cls);
  const changed = Object.entries(params).filter(([key, value]) => defaults[key] !== value);
  return changed.length > 0 ? { type, params: Object.fromEntries(changed) } : { type };
}

// The script instances of each node, in list order. Never kept in `userData`: that is saved.
const byNode = new WeakMap<Object3D, Array<Script>>();

/** The node's scripts in list order; empty for a node with none or one that is not built. */
export function scriptsOn(node: Object3D): ReadonlyArray<Script> {
  return byNode.get(node) ?? [];
}

/** Engine-internal: records the scripts `buildScene` made for `node`. */
export function setScriptsOn(node: Object3D, list: Array<Script>): void {
  byNode.set(node, list);
}
