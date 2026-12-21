import { Object3D } from "three";
import type { GameResult, Player } from "./contract.ts";
import type { ParamValue, ScriptRegistry } from "./script.ts";
import { buildScene, createScripts, markRuntime } from "./build.ts";
import { withBuiltins } from "./builtins.ts";
import { Collider, overlap } from "./collider.ts";
import type { Overlap } from "./collider.ts";
import { checkScripts } from "./scene.ts";
import { Script, scriptsOn } from "./script.ts";

/** Game-wide logic run every substep, before scripts. */
export type System = (world: World, dt: number) => void;

export interface GameEvent {
  type: string;
}

export interface WorldOptions {
  /** The scene as Three.js JSON. */
  scene: unknown;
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
  /** The game's own scripts, as given. */
  /** The game's scripts plus the built-ins. */
  readonly #registry: ScriptRegistry;
  readonly #systems: Array<System>;
  readonly #random: () => number;
  readonly #maxStep: number | undefined;
  readonly #end: ((result: GameResult) => void) | undefined;
  readonly #inputs = new Map<string, unknown>();
  /** Every object in the tree that is not runtime-flagged yet; new ones get flagged. */
  readonly #known = new WeakSet<Object3D>();
  #ended = false;
  #disposed = false;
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
    this.root = buildScene(opts.scene, opts.scripts);
    this.root.traverse((node) => this.#known.add(node));
    hideEditorOnly(this.root);
    this.#start(this.root);
  }

  /** Every script of `cls` in the tree, in tree order. */
  all<T extends Script>(cls: abstract new () => T): Array<T> {
    const out: Array<T> = [];
    this.root.traverse((node) => {
      for (const script of scriptsOn(node)) {
        // Querying scripts by class is a subclass test; scripts may extend abstract bases.
        // oxlint-disable-next-line @nkzw/no-instanceof
        if (script instanceof cls) {
          out.push(script);
        }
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

  /**
   * Adds a node named `script` carrying that script, runs its `build()` then `ready()`.
   * The node and what its scripts add are runtime: never saved.
   * Throws for an unknown script or param, as a scene file would.
   */
  spawn(
    script: string,
    params: Record<string, ParamValue> = {},
    parent: Object3D = this.root,
  ): Script {
    const node = new Object3D();
    node.name = script;
    node.userData.scripts = [{ type: script, params }];
    const spawned = new Object3D();
    spawned.add(node); // checkScripts looks at the children of its root
    checkScripts(spawned, this.#registry);
    parent.add(node);
    const made = createScripts(node, this.#registry);
    for (const s of made) {
      s.build();
    }
    hideEditorOnly(node);
    this.#start(node);
    return made[0];
  }

  /** Runs `destroy()` on the node's scripts and its descendants', then detaches it. */
  remove(node: Object3D): void {
    this.#destroyAll(node);
    node.removeFromParent();
  }

  /**
   * Systems in substeps of at most `maxStep`, then every script's `update(dt)` once.
   * A script removed earlier in the frame gets no `update`.
   */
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
      if (this.#inTree(script.node)) {
        script.update(dt);
      }
    }
    this.#visible = [];
  }

  /**
   * Every touching pair of colliders with `a` in `groupA` and `b` in `groupB`, in tree order.
   * Within one group each pair appears once and a collider never pairs with itself.
   */
  overlaps(groupA: string, groupB: string): Array<Overlap> {
    const colliders = this.all(Collider);
    const out: Array<Overlap> = [];
    colliders.forEach((a, i) => {
      if (a.params.group !== groupA) {
        return;
      }
      const others = groupA === groupB ? colliders.slice(i + 1) : colliders;
      for (const b of others) {
        const hit = b.params.group === groupB ? overlap(a, b) : undefined;
        if (hit !== undefined) {
          out.push(hit);
        }
      }
    });
    return out;
  }

  /** Runs `destroy()` on every script. Later calls do nothing. */
  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;
    this.#destroyAll(this.root);
  }

  /** Attaches the world to the scripts under `top`, runs their `ready()`, then flags what they added as runtime. */
  #start(top: Object3D) {
    const scripts: Array<Script> = [];
    top.traverse((node) => scripts.push(...scriptsOn(node)));
    for (const script of scripts) {
      script.attachWorld(this);
    }
    for (const script of scripts) {
      script.ready();
    }
    markRuntime(top, this.#known);
  }

  #destroyAll(node: Object3D) {
    node.traverse((n) => {
      for (const script of scriptsOn(n)) {
        script.destroy();
      }
    });
  }

  #inTree(node: Object3D): boolean {
    let n: Object3D | null = node;
    while (n !== null && n !== this.root) {
      n = n.parent;
    }
    return n === this.root;
  }
}

/** Play never shows what is flagged `userData.editorOnly` (e.g. collider outlines). */
function hideEditorOnly(node: Object3D) {
  node.traverse((n) => {
    if (n.userData.editorOnly === true) {
      n.visible = false;
    }
  });
}

/** Builds the scene and starts play: every script's `build()`, then every `ready()`, in tree order. */
export function createWorld(opts: WorldOptions): World {
  return new World(opts);
}
