import type { Object3D } from "three";
import type { GameResult, Player } from "./contract.ts";
import type { SceneFile } from "./scene.ts";
import type { ParamValue, ScriptRegistry } from "./script.ts";
import { buildNode, buildScene } from "./build.ts";
import { withBuiltins } from "./builtins.ts";
import { Script, scriptOf } from "./script.ts";

/** Game-wide logic run every substep, before scripts. */
export type System = (world: World, dt: number) => void;

export interface GameEvent {
  type: string;
}

export interface WorldOptions {
  scene: SceneFile;
  scripts: ScriptRegistry;
  systems: Array<System>;
  players: Array<Player>;
  container?: HTMLElement;
  random?: () => number;
  /** Longest system substep; a frame's `dt` is split into equal substeps no longer than this. */
  maxStep?: number;
  end?: (result: GameResult) => void;
}

/** A scene in play: its node tree, systems, input, events and end. */
export class World {
  readonly root: Object3D;
  readonly players: Array<Player>;
  readonly container: HTMLElement | undefined;
  readonly #registry: ScriptRegistry;
  readonly #systems: Array<System>;
  readonly #random: () => number;
  readonly #maxStep: number | undefined;
  readonly #end: ((result: GameResult) => void) | undefined;
  readonly #inputs = new Map<string, unknown>();
  #ended = false;
  /** Events emitted since the last swap. */
  #current: Array<GameEvent> = [];
  /** Events `events()` returns. */
  #visible: Array<GameEvent> = [];

  /** Builds the scene, then runs every script's `ready()` in tree order. */
  constructor(opts: WorldOptions) {
    this.players = opts.players;
    this.container = opts.container;
    this.#registry = withBuiltins(opts.scripts);
    this.#systems = opts.systems;
    this.#random = opts.random ?? Math.random;
    this.#maxStep = opts.maxStep;
    this.#end = opts.end;
    const { root, scripts } = buildScene(opts.scene, opts.scripts);
    this.root = root;
    this.#start(scripts);
  }

  /** Every script of `cls` in the tree, in tree order. */
  all<T extends Script>(cls: abstract new () => T): Array<T> {
    const out: Array<T> = [];
    this.root.traverse((node) => {
      const script = scriptOf(node);
      // Querying scripts by class is a subclass test; scripts may extend abstract bases.
      // oxlint-disable-next-line @nkzw/no-instanceof
      if (script instanceof cls) {
        out.push(script);
      }
    });
    return out;
  }

  /** The first script of `cls` in tree order. Throws if there is none. */
  first<T extends Script>(cls: abstract new () => T): T {
    const [script] = this.all(cls);
    if (script === undefined) {
      throw new Error(`no ${cls.name} script in the world`);
    }
    return script;
  }

  /** The player's latest input, as the controller sent it. */
  input<T>(playerId: string): T | undefined {
    // Input is whatever the game's controller sends; the game names its shape.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return this.#inputs.get(playerId) as T | undefined;
  }

  setInput(playerId: string, data: unknown): void {
    this.#inputs.set(playerId, data);
  }

  /** A system's event reaches this frame's scripts; a script's event reaches the next frame. */
  emit(event: GameEvent): void {
    this.#current.push(event);
  }

  events(): ReadonlyArray<GameEvent> {
    return this.#visible;
  }

  random(): number {
    return this.#random();
  }

  /** Ends the game. Only the first call is forwarded. */
  end(result: GameResult): void {
    if (this.#ended) {
      return;
    }
    this.#ended = true;
    this.#end?.(result);
  }

  /** Adds a node named `script` carrying that script, runs its `build()` then `ready()`. */
  spawn(
    script: string,
    params: Record<string, ParamValue> = {},
    parent: Object3D = this.root,
  ): Script {
    const made: Array<Script> = [];
    buildNode({ name: script, script, params }, parent, this.#registry, made);
    this.#start(made);
    return made[0];
  }

  /** Runs `destroy()` on the node's scripts and its descendants', then detaches it. */
  remove(node: Object3D): void {
    this.#destroyAll(node);
    node.removeFromParent();
  }

  /** Systems in substeps of at most `maxStep`, then every script's `update(dt)` once. */
  step(dt: number): void {
    this.#visible = this.#current;
    this.#current = [];
    const substeps = this.#maxStep === undefined ? 1 : Math.max(1, Math.ceil(dt / this.#maxStep));
    for (let i = 0; i < substeps; i++) {
      for (const system of this.#systems) {
        system(this, dt / substeps);
      }
    }
    this.#visible = [...this.#visible, ...this.#current];
    this.#current = [];
    for (const script of this.all(Script)) {
      script.update(dt);
    }
    this.#visible = [];
  }

  overlaps(_groupA: string, _groupB: string): never {
    throw new Error("not implemented");
  }

  /** Runs `destroy()` on every script. */
  dispose(): void {
    this.#destroyAll(this.root);
  }

  #start(scripts: Array<Script>) {
    for (const script of scripts) {
      script.attachWorld(this);
    }
    for (const script of scripts) {
      script.ready();
    }
  }

  #destroyAll(node: Object3D) {
    node.traverse((n) => scriptOf(n)?.destroy());
  }
}

/** Builds the scene and starts play: every script's `build()`, then every `ready()`, in tree order. */
export function createWorld(opts: WorldOptions): World {
  return new World(opts);
}
