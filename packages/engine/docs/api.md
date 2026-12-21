# API reference

Everything exported from the package entry (`src/index.ts`), grouped by module. Signatures are abridged; the source has the full types. Errors are `Error`s with the quoted messages.

## Script (`script.ts`)

### `abstract class Script<P = Record<string, ParamValue>>`

Behaviour attached to one node. Every lifecycle method is a no-op unless overridden.

| Member               | Meaning                                                                               |
| -------------------- | ------------------------------------------------------------------------------------- |
| `static params`      | `Record<string, ParamDefault>`: param names and defaults. Default `{}`.               |
| `node: Object3D`     | The node the script is on.                                                            |
| `params: P`          | Defaults with the node's overrides.                                                   |
| `get world(): World` | The world in play. Throws `script.world is only available in play mode` outside play. |
| `get(cls)`           | A sibling script on the same node that is an instance of `cls`, or `undefined`.       |
| `build()`            | Makes visuals from params. Runs without a world too.                                  |
| `ready()`            | Play only, once, after every node is built.                                           |
| `update(dt)`         | Play only, once per frame, after systems.                                             |
| `destroy()`          | Play only: frees what `ready()` made.                                                 |
| `attachWorld(world)` | Engine-internal: the world calls it when play starts.                                 |

### Types

- `ParamValue = number | string | boolean`.
- `ParamDefault = ParamValue | { choice: ReadonlyArray<string>; value: string }`. A string starting `#` is a colour.
- `ScriptClass`: a `Script` constructor with `static params`.
- `ScriptRegistry = Record<string, ScriptClass>`: script name → class. The name is what scenes store.
- `ScriptEntry = { type: string; params?: Record<string, ParamValue> }`: one script in `userData.scripts`.

### Functions

- `resolveParams(cls, overrides = {})`: the class's defaults (a choice gives its `value`) with `overrides` on top.
- `scriptEntry(type, cls, params = {})`: a `ScriptEntry` holding only the params that differ from the defaults; no `params` key when none do.
- `scriptsOn(node)`: the node's scripts in list order; empty for a node with none or one that is not built.
- `setScriptsOn(node, list)`: engine-internal: records the scripts `createScripts` made.

## Scenes (`scene.ts`)

- `type SceneJson`: `{ object: Record<string, unknown> } & Record<string, unknown>`: what `Object3D.toJSON()` returns.
- `readScene(json: unknown): Object3D`: Three.js JSON to a tree; runs no scripts. Throws `Not a Three.js scene` without an `object`.
- `writeScene(root: Object3D): SceneJson`: `root.toJSON()` after `updateMatrixWorld(true)`, skipping objects flagged `userData.runtime` and their subtrees.
- `formatScene(json: SceneJson): string`: 2-space indent and a final newline.
- `entriesOf(node): Array<ScriptEntry>`: the node's `userData.scripts`; `[]` if none.
- `checkScripts(root, registry): void`: throws `Unknown script "X" on node "Path/To/Node"`, `Unknown param "p" for script "X" on node "…"` or `Param "p" for script "X" on node "…" must be a number` (a boolean, a string, or `one of a, b`). `registry` must include the built-ins. A node's path is the names from the root's child down, joined by `/`.

## Building (`build.ts`)

- `buildScene(json, registry): Object3D`: reads and checks the scene, then makes each node's scripts and runs their `build()` in tree then list order. Adds the built-ins to `registry`. What scripts add is flagged runtime. Throws what `readScene` and `checkScripts` throw.
- `createScripts(node, registry): Array<Script>`: makes one node's scripts from its `userData.scripts` and records them. `registry` must include the built-ins.
- `markRuntime(root, known: WeakSet<Object3D>): void`: flags every object under `root` that is not in `known` as runtime and adds it to `known`.

## Built-ins (`builtins.ts`)

- `builtinScripts: ScriptRegistry`: `{ Collider }`.
- `withBuiltins(scripts): ScriptRegistry`: `scripts` plus the built-ins. Throws `script "Collider" clashes with the built-in script of that name` for a script with a built-in's name.

## Colliders (`collider.ts`)

- `initPhysics(): Promise<void>`: starts Rapier's WebAssembly once; later calls return the same promise. `createWorld` and `mount` call it for you.
- `class Collider extends Script`: a Rapier shape that follows its node. Params: `shape` (`cuboid` default), `hx`, `hy`, `hz` (`0.5`), `radius` (`0.5`), `halfHeight` (`0.5`), `group` (`"default"`), `ox`, `oy`, `oz` (`0`). See [colliders](./guides/colliders.md).
  - `owner(cls)`: the script of `cls` on this node or the nearest ancestor that has one, or `undefined`.
  - `contact(other): Contact | undefined`: how to push this collider out of `other`. Needs `initPhysics()` done and `matrixWorld` current. Throws `collider "…" needs a mesh for shape "…"` for a hull or trimesh on a non-mesh.
- `interface Contact { a: Collider; b: Collider; normal: Vector3; depth: number }`: `normal` is a unit vector pushing `a` out of `b`; `depth` is how far in (`0` when just touching).

## Input (`input.ts`)

- `type ActionKind = "axis" | "button"`.
- `type Actions = Record<string, ActionKind>`: the actions every owner has.
- `interface Input { axis(name): number; held(name): boolean; pressed(name): boolean }`: what scripts read. Throws `unknown action "x"` for an undeclared name, `"x" is a button, not an axis` (or the reverse) for the wrong kind.
- `interface ActionWriter { setAxis(name, value); hold(name); release(name); tap(name) }`: what a binding writes. `setAxis` clamps to −1…1 and ignores a non-finite value. `hold` holds until `release` and presses on the frame it goes down (not if already held). `tap` presses and holds for one frame.
- `interface Binding { source: string; owner: string; read(message: unknown, input: ActionWriter): void; takes?(key: string): boolean }`: turns one source's messages into one owner's actions; `read` ignores messages of the wrong shape. `takes` is set by `keys` only.
- `interface InputOptions { actions: Actions; bindings: Array<Binding> }`.
- `class InputState implements Input, ActionWriter`: one owner's input. `new InputState(actions)`; adds `endFrame()`, which clears `pressed` and taps. The world makes these; you rarely do.
- `type KeyMap = Record<string, { axis: string; dir: -1 | 1 } | { button: string }>`: key → axis direction or button.
- `type KeyMessage = { key: string; down: boolean }`: what `keys` reads.
- `keys(owner, map: KeyMap): Binding`: source `"keyboard"`. An axis is the clamped sum of its held keys' directions; a repeated down for a held key is ignored; other keys and malformed messages are ignored.
- `normalizeKey(key: string): string`: a one-character key is lower-cased; longer names (`ArrowUp`) stay as they are.

## Keyboard (`keyboard.ts`)

- `listenKeyboard(target: EventTarget, send: (message: KeyMessage) => void, takes: (key: string) => boolean): () => void`: sends `target`'s `keydown`/`keyup` events as `{ key, down }`. Calls `preventDefault` only for keys where `takes(normalizeKey(key))` is true. Sends a release for each key still down on `blur`. Returns a function that removes the listeners.

## World (`world.ts`)

- `type System = (world: World, dt: number) => void`.
- `interface GameEvent { type: string }`: extend it for your events.
- `interface WorldOptions`:

| Field        | Meaning                                                         |
| ------------ | --------------------------------------------------------------- |
| `scene`      | The scene as Three.js JSON.                                     |
| `scripts`    | `ScriptRegistry`.                                               |
| `systems`    | `Array<System>`, run in order.                                  |
| `input?`     | `InputOptions`; none by default.                                |
| `services?`  | `ReadonlyArray<object>`; none by default.                       |
| `container?` | `HTMLElement` for scripts that build DOM; `undefined` headless. |
| `random?`    | `() => number`; default `Math.random`.                          |
| `maxStep?`   | Longest system substep; default: one substep per frame.         |

- `createWorld(opts: WorldOptions): Promise<World>`: awaits `initPhysics()`, then `new World(opts)`.
- `class World`: `new World(opts)` builds the scene and runs every script's `ready()`; Rapier must already be initialised. Throws what `buildScene` throws.
  - `root: Object3D`, `container: HTMLElement | undefined`.
  - `all(cls): Array<T>`: every script that is an instance of `cls`, in tree order.
  - `first(cls): T`: the first of those. Throws `no <Cls> script in the world`.
  - `input(owner): Input`: the owner's input; an owner that sent nothing reads `0` / `false`.
  - `send(source, message): void`: gives the message to every binding of `source`, in list order. A source with no bindings is ignored. `pressed` lasts until the end of the next `step`.
  - `service(cls): T`: the first service that is an instance of `cls`. Throws `no <Cls> service`.
  - `emit(event)`: a system's event reaches this frame's scripts; a script's reaches the next frame's systems and scripts.
  - `events(): ReadonlyArray<GameEvent>`: events visible now.
  - `random(): number`.
  - `spawn(script, params = {}, parent = root): Script`: adds a node named `script` carrying it, runs `build()` then `ready()`, flags it runtime, returns the script. Throws for an unknown script or param.
  - `remove(node)`: runs `destroy()` on the node's and descendants' scripts, then detaches it.
  - `step(dt)`: systems in substeps of at most `maxStep`, then every script's `update(dt)`, then events and `pressed` clear. A script removed earlier in the frame gets no `update`.
  - `contacts(groupA, groupB): Array<Contact>`: every touching pair, `a` in `groupA`, `b` in `groupB`, in tree order. Within one group each pair appears once. Call `root.updateMatrixWorld()` first.
  - `dispose()`: runs `destroy()` on every script; later calls do nothing.

## Shell (`mount.ts`)

- `mount(container: HTMLElement, opts: MountOptions): Mounted`: runs a scene in `container`. Throws for a scene that is not Three.js JSON or that names an unknown script or param. The game starts once Rapier is ready; `stop()` before then means it never starts; a failure while starting is logged as `The game did not start:`.
- `interface MountOptions`:

| Field       | Meaning                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------- |
| `scene`     | The scene as Three.js JSON.                                                                   |
| `scripts`   | `ScriptRegistry`.                                                                             |
| `systems`   | `Array<System>`.                                                                              |
| `input?`    | `InputOptions`.                                                                               |
| `services?` | `ReadonlyArray<object>`.                                                                      |
| `keyboard?` | `true` sends the window's key events to source `"keyboard"` (see [input](./guides/input.md)). |
| `maxDt?`    | Longest frame `dt` in seconds; default `1 / 30`.                                              |
| `maxStep?`  | Longest system substep in seconds.                                                            |
| `render?`   | `(ctx: RenderContext) => RenderHook`; replaces the default draw.                              |

- `interface Mounted { stop(): void; send(source, message): void }`: `send` is dropped before the game has started and after `stop()`.
- `interface RenderContext { renderer: WebGLRenderer; scene: Scene; world: World; camera: () => PerspectiveCamera }`: `scene` holds `world.root`; `camera()` throws `no perspective camera in the scene` if there is none.
- `interface RenderHook { resize(width, height): void; render(dt): void; dispose(): void }`.
