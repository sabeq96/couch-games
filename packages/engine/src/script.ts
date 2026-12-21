import type { Object3D } from "three";

export type ParamValue = number | string | boolean;
/** A param's default. Its type sets the param's type; a string starting `#` is a colour. */
export type ParamDefault = ParamValue | { choice: ReadonlyArray<string>; value: string };

/** Stand-in for the play-mode world; the world module replaces it. */
export interface World {
  readonly root: Object3D;
}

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

export function scriptOf(node: Object3D): Script | undefined {
  // Only the engine sets `userData.script`, always to a Script.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return node.userData.script as Script | undefined;
}
