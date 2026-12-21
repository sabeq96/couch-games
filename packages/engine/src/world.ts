import { Object3D } from "three";
import type { ParamValue, ScriptRegistry } from "./script.ts";
import { buildScene, createScripts, markRuntime } from "./build.ts";
import { withBuiltins } from "./builtins.ts";
import { Collider, initPhysics } from "./collider.ts";
import type { Contact } from "./collider.ts";
import { InputState } from "./input.ts";
import type { Actions, Binding, Input, InputOptions } from "./input.ts";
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
  /** The actions owners have and the bindings that write them; none by default. */
  input?: InputOptions;
  /** Game-wide objects scripts and systems look up with `service`. */
  services?: ReadonlyArray<object>;
  container?: HTMLElement;
  random?: () => number;
  /** Longest system substep; a frame's `dt` is split into equal substeps no longer than this. */
  maxStep?: number;
}

/** A scene in play: its node tree, systems, input, services and events. */
export class World {
  readonly root: Object3D;
  readonly container: HTMLElement | undefined;
  /** The game's scripts plus the built-ins. */
  readonly #registry: ScriptRegistry;
  readonly #systems: Array<System>;
  readonly #random: () => number;
  readonly #maxStep: number | undefined;
  readonly #actions: Actions;
  readonly #bindings: Array<Binding>;
  readonly #services: ReadonlyArray<object>;
  readonly #inputs = new Map<string, InputState>();
  /** Every object in the tree that is not runtime-flagged yet; new ones get flagged. */
  readonly #known = new WeakSet<Object3D>();
  #disposed = false;
  /** Events emitted since the last swap. */
  #current: Array<GameEvent> = [];
  /** Events `events()` returns. */
  #visible: Array<GameEvent> = [];

  /** Builds the scene, then runs every script's `ready()` in tree order. */
  constructor(opts: WorldOptions) {
    this.container = opts.container;
    this.#actions = opts.input?.actions ?? {};
    this.#bindings = opts.input?.bindings ?? [];
    this.#services = opts.services ?? [];
    this.#registry = withBuiltins(opts.scripts);
    this.#systems = opts.systems;
    this.#random = opts.random ?? Math.random;
    this.#maxStep = opts.maxStep;
    this.root = buildScene(opts.scene, opts.scripts);
    this.root.traverse((node) => this.#known.add(node));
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

  /** The owner's input; an owner who sent nothing reads as `0`/`false`. */
  input(owner: string): Input {
    return this.#state(owner);
  }

  /** Feeds a source's message to each binding of that source, in list order. `pressed` lasts until the end of the next `step`. */
  send(source: string, message: unknown): void {
    for (const binding of this.#bindings) {
      if (binding.source === source) {
        binding.read(message, this.#state(binding.owner));
      }
    }
  }

  /** The first service that is an instance of `cls`. Throws if there is none. */
  service<T extends object>(cls: abstract new (...args: never) => T): T {
    for (const service of this.#services) {
      // Looking a service up by class is a subclass test.
      // oxlint-disable-next-line @nkzw/no-instanceof
      if (service instanceof cls) {
        return service;
      }
    }
    throw new Error(`no ${cls.name} service`);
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
    for (const state of this.#inputs.values()) {
      state.endFrame();
    }
  }

  /**
   * Every touching pair of colliders with `a` in `groupA` and `b` in `groupB`, in tree order.
   * `normal` is a unit vector from `b` to `a`. Within one group each pair appears once and a
   * collider never pairs with itself. Call `root.updateMatrixWorld()` first: positions come from `matrixWorld`.
   */
  contacts(groupA: string, groupB: string): Array<Contact> {
    const colliders = this.all(Collider);
    const out: Array<Contact> = [];
    colliders.forEach((a, i) => {
      if (a.params.group !== groupA) {
        return;
      }
      const others = groupA === groupB ? colliders.slice(i + 1) : colliders;
      for (const b of others) {
        const hit = b.params.group === groupB ? a.contact(b) : undefined;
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

  #state(owner: string): InputState {
    let state = this.#inputs.get(owner);
    if (state === undefined) {
      state = new InputState(this.#actions);
      this.#inputs.set(owner, state);
    }
    return state;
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

/** Starts Rapier, then builds the scene and starts play: every script's `build()`, then every `ready()`, in tree order. */
export async function createWorld(opts: WorldOptions): Promise<World> {
  await initPhysics();
  return new World(opts);
}
