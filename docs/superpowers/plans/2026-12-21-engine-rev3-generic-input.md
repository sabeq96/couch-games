# Engine revision 3: generic input, no players, real docs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `@couch/engine` generic (sources → bindings → owner actions, services, `mount`), move every couch concept into a couch layer in `packages/games`, and write generic engine docs.

**Architecture:** The engine keeps scenes/scripts/systems/colliders and gains a generic input model and a `mount` shell. `packages/games/src/couch/` holds the launcher format, phone layouts as bindings, the keyboard stand-in, a `Couch` service and `defineCouchGame`, which wraps `mount`. Pong, the launcher and the editor move onto the couch layer with no behaviour change.

**Tech Stack:** TypeScript, Three.js 0.187, Rapier (compat) 0.12, Vue 3, Vite+ (`vp`), vitest via `vite-plus/test`, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-21-engine-rev3-generic-input-design.md`

## Global Constraints

- Lint (`npx vp lint`, run after each task) forbids `instanceof` (use the existing `// oxlint-disable-next-line @nkzw/no-instanceof` with a reason where a class test is the point), `any`, functions returning `unknown`, value widening, non-hoisted helpers (use `function` declarations) and `console` (the existing `console.error` in the shell keeps its disable comment if it has one; otherwise reuse the pattern already in `game.ts`).
- No couch word (player, score, palette, tilt, dpad, kart, phone layout) in `packages/engine/src` or `packages/engine/docs` — except the README's single "In this repo" section.
- Tests import from `vite-plus/test`. Engine-internal test helpers: `packages/engine/src/testScene.ts` (`sceneOf`).
- Never add dependencies by hand; this plan adds none.
- Commits end with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01YGnoZiZUEfM5SZceEpxeFy
  ```
- Repo is green (`npm run ready`) after Task 3 and stays green after. Task 2 may leave `packages/games` and the apps failing to typecheck; engine tests must pass.

## Review Focus

1. **Key auto-repeat / held keys**: a repeated `keydown` for a held key must not fire `pressed` again; a key held while the window blurs is released. → Task 1 tests `keys` repeat; Task 2 tests `listenKeyboard` blur.
2. **Shift / CapsLock**: `W` and `w` hit the same `keys` entry (both sides go through `normalizeKey`). → Task 1.
3. **Mixed and shared sources**: one source driving four owners, and two sources driving one owner, both work. → Task 2 world tests.
4. **Messages before start / after stop**: `send` before Rapier is ready and after `stop()` is silently dropped. → Task 2 mount tests.
5. **Bad axis values**: `NaN`/`Infinity` from a binding are ignored; values outside −1…1 are clamped. → Task 1.

---

### Task 1: Generic input core (engine)

**Files:**
- Modify: `packages/engine/src/input.ts`
- Test: `packages/engine/src/input.test.ts`

**Interfaces:**
- Produces (exported from `input.ts`, re-exported by `index.ts` in Task 2):
  - `type ActionKind = "axis" | "button"`; `type Actions = Record<string, ActionKind>`
  - `interface Input { axis(name: string): number; held(name: string): boolean; pressed(name: string): boolean }` (unchanged)
  - `interface ActionWriter { setAxis(name: string, value: number): void; hold(name: string): void; release(name: string): void; tap(name: string): void }` (the spec's `axis(name, value)` is named `setAxis`, since `Input.axis(name)` reads)
  - `interface Binding { source: string; owner: string; read(message: unknown, input: ActionWriter): void; takes?(key: string): boolean }` — `takes` is set by `keys()` only: whether a normalised key is in its map (the keyboard listener uses it to `preventDefault`)
  - `interface InputOptions { actions: Actions; bindings: Array<Binding> }`
  - `class InputState implements Input, ActionWriter` — `constructor(actions: Actions)`, plus `endFrame()`; same press/hold/tap semantics as revision 2, `setAxis` clamps to −1…1 and ignores non-finite values.
  - `type KeyMap = Record<string, { axis: string; dir: -1 | 1 } | { button: string }>` (unchanged)
  - `function keys(owner: string, map: KeyMap): Binding` — source `"keyboard"`, reads `{ key: string; down: boolean }`
  - `type KeyMessage = { key: string; down: boolean }`
  - `function normalizeKey(key: string): string` (unchanged)
- Removes from `input.ts`: `LAYOUTS`, `Layout`, `createKeyboard`, `KeyboardMessage`, `feedTilt`, `buttonMessage`, `field`, the `ControllerLayout` import (Task 3 re-homes them in the couch layer — copy them out to a scratch note or rely on git history: `git show a9b6d34:packages/engine/src/input.ts`).

- [ ] **Step 1: Write failing tests** in `input.test.ts`, replacing the layout/keyboard tests (those move to the couch layer in Task 3):
  - `InputState`: `new InputState({ move: "axis", jump: "button" })`; `setAxis("move", 0.5)` → `axis("move") === 0.5`; `setAxis("move", 3)` → `1`; `setAxis("move", -3)` → `-1`; `setAxis("move", NaN)` and `Infinity` leave the previous value; `hold("jump")` → `pressed` and `held` true, after `endFrame()` `pressed` false, `held` true; `release` → `held` false; `tap("jump")` → `pressed`/`held` true for the frame, both false after `endFrame()`; a second `hold` while held does not set `pressed` again.
  - Throws: `axis("nope")`, `held("nope")`, `setAxis("jump", 1)` (button used as axis), `hold("move")` (axis used as button) each throw with a message naming the action (`/nope/`, `/jump/`, `/move/`).
  - `keys("p1", { a: { axis: "move", dir: -1 }, d: { axis: "move", dir: 1 }, " ": { button: "jump" } })`: `source === "keyboard"`, `owner === "p1"`; feeding `{ key: "a", down: true }` → `move` −1; then `{ key: "d", down: true }` → `0`; `{ key: "a", down: false }` → `1`; `{ key: " ", down: true }` twice → `pressed("jump")` true, after `endFrame()` a third `{ key: " ", down: true }` leaves `pressed` false (auto-repeat); `{ key: " ", down: false }` → `held` false; `{ key: "A", down: true }` with map key `"a"` hits it, and a map key `"W"` is hit by `"w"`; messages `null`, `5`, `{}`, `{ key: "a" }`, `{ key: 1, down: true }`, and unmapped keys change nothing.
  - `normalizeKey` tests kept.

- [ ] **Step 2: Run** `cd packages/engine && npx vp test src/input.test.ts` — expect FAIL (no `keys`, constructor arity).

- [ ] **Step 3: Implement.** `InputState` keeps its maps and checks each name against `actions` (`#check(name, kind)` throws `` `unknown action "${name}"` `` or `` `"${name}" is a ${actual}, not a ${kind}` ``). `keys` keeps its own set of held keys per binding (closure) to compute the axis as the clamped sum of held keys' `dir`s and to ignore repeats; buttons `hold` on down, `release` on up. Normalise the map's keys once when `keys` is called.

- [ ] **Step 4: Run** the same test — PASS. Then `npx vp lint packages/engine/src/input.ts`.

- [ ] **Step 5: Commit** `input.ts`, `input.test.ts`: "Engine: generic actions, bindings and keyboard binding".

---

### Task 2: Generic World, services, `mount`, keyboard listener (engine)

**Files:**
- Modify: `packages/engine/src/world.ts`, `packages/engine/src/world.test.ts`, `packages/engine/src/index.ts`
- Create: `packages/engine/src/mount.ts` (from `game.ts`), `packages/engine/src/mount.test.ts` (from `game.test.ts`), `packages/engine/src/keyboard.ts`, `packages/engine/src/keyboard.test.ts`
- Delete: `packages/engine/src/game.ts`, `packages/engine/src/game.test.ts`, `packages/engine/src/contract.ts`

**Interfaces:**
- Consumes: Task 1's `InputState`, `InputOptions`, `Binding`, `KeyMessage`, `normalizeKey`.
- Produces:
  - `WorldOptions { scene: unknown; scripts: ScriptRegistry; systems: Array<System>; input?: InputOptions; services?: ReadonlyArray<object>; container?: HTMLElement; random?: () => number; maxStep?: number }`
  - `World#input(owner: string): Input` — lazily one `InputState(actions)` per owner; with no `input` option, `actions` is `{}`.
  - `World#send(source: string, message: unknown): void` — each binding with `binding.source === source`, in list order, calls `binding.read(message, this.#state(binding.owner))`.
  - `World#service<T extends object>(cls: abstract new (...args: never) => T): T` — first service that is an instance of `cls`; throws `` `no ${cls.name} service` ``.
  - Removed: `World#players`, `World#setInput`, `World#end`, `GameEvent` stays.
  - `keyboard.ts`: `function listenKeyboard(target: EventTarget, send: (message: KeyMessage) => void, takes: (key: string) => boolean): () => void` — `keydown`/`keyup` → `send({ key: e.key, down })`; `preventDefault()` only when `takes(normalizeKey(e.key))`; on `blur` sends `{ key, down: false }` for every key still down; returns a function removing all three listeners. Reads `key` via `"key" in e && typeof e.key === "string"` (no `instanceof`).
  - `mount.ts`: `function mount(container: HTMLElement, opts: MountOptions): Mounted`; `interface MountOptions { scene: unknown; scripts: ScriptRegistry; systems: Array<System>; input?: InputOptions; services?: ReadonlyArray<object>; keyboard?: boolean; maxDt?: number; maxStep?: number; render?: (ctx: RenderContext) => RenderHook }`; `interface Mounted { stop(): void; send(source: string, message: unknown): void }`; `RenderContext`, `RenderHook` unchanged. `maxDt` default `1 / 30`. Engine-internal `mountWith(container, opts, createRenderer)` replaces `sceneGameWith`. `keyboard: true` → `listenKeyboard(window, (m) => send("keyboard", m), (k) => keyboard bindings map k)`; "keyboard bindings map k" = some binding with source `"keyboard"` reports it; add an optional `takes?(key: string): boolean` to `Binding`, set by `keys()`. 
  - `index.ts` exports: everything from `script`, `scene`, `build`, `builtins`, `world`; `Collider`, `initPhysics`, `Contact`; from `input.ts`: `InputState`, `keys`, `normalizeKey` and types `Input`, `ActionKind`, `Actions`, `ActionWriter`, `Binding`, `InputOptions`, `KeyMap`, `KeyMessage`; `listenKeyboard`; `mount` and types `MountOptions`, `Mounted`, `RenderContext`, `RenderHook`. No `contract.ts`, `defineSceneGame`, `SceneGame`, `SceneGameOptions`, `LAYOUTS`, `createKeyboard`, `Layout`.

- [ ] **Step 1: Write failing world tests** (adapt existing ones: drop `players`/`layout`/`end` from `createWorld` calls; delete the `end` describe and the "keeps the players" test, keeping its container assertion):
  - `send` routes: actions `{ move: "axis" }`, bindings `[b("pad", "p1"), b("pad", "p2"), b("kbd", "p1")]` where `b` writes `setAxis("move", message.v)` (owner-specific fake read): `send("pad", …)` writes p1 and p2; `send("kbd", …)` after it overrides p1 only (two sources, one owner); `send("unknown", …)` changes nothing; four bindings from source `"gamepad:0"` to owners `a b c d`, each reading its own field of one message, set four different axes (one source, four owners).
  - `pressed` set by `send` lasts until the end of the next `step` (adapt the existing dpad test using a `tap` binding).
  - `input("nobody").axis("move") === 0`; `input("p1").axis("nope")` throws.
  - `service`: `class Score { n = 1 }`, `class Other {}`; `services: [new Score()]` → `service(Score).n === 1`; `service(Other)` throws `/no Other service/`; a subclass instance is found by its base class.

- [ ] **Step 2: Write failing keyboard tests** (`keyboard.test.ts`) with a plain `EventTarget` and `Object.assign(new Event("keydown", { cancelable: true }), { key: "W" })`: sends `{ key: "W", down: true }` then on keyup `{ key: "W", down: false }`; `defaultPrevented` is true only when `takes` returns true for `"w"`; `blur` after two keydowns sends two `down: false` messages and none after that; after the returned remover runs, events send nothing.

- [ ] **Step 3: Write failing mount tests** by moving `game.test.ts` to `mount.test.ts`: same fakes; calls become `mountWith(container, opts, () => fakeRenderer)`; `Ender` test removed; keep the shell tests (dt cap, resize, camera, render hook, stop before start never starts, stop tears down, unknown script throws synchronously from `mount` naming the node, non-JSON scene throws). Add: `send("src", m)` before `initPhysics` resolves is dropped (binding `read` spy not called) and after start reaches the binding; `send` after `stop()` is dropped; `maxDt` omitted caps `dt` at `1 / 30`.

- [ ] **Step 4: Run** `cd packages/engine && npx vp test` — FAIL.

- [ ] **Step 5: Implement** `world.ts`, `keyboard.ts`, `mount.ts`, `index.ts` per Interfaces; delete `game.ts`, `game.test.ts`, `contract.ts`. `world.service` uses the existing class-test lint-disable pattern.

- [ ] **Step 6: Run** `cd packages/engine && npx vp test` — PASS; `npx vp lint packages/engine`; `npx tsc -p packages/engine --noEmit` (or the package's `vp check`) clean. `packages/games` and apps are expected to fail typecheck until Task 3.

- [ ] **Step 7: Commit**: "Engine: generic World input and services, mount shell, keyboard source".

---

### Task 3: Couch layer, Pong, launcher and editor on it

**Files:**
- Create: `packages/games/src/couch/contract.ts`, `couch/layouts.ts`, `couch/layouts.test.ts`, `couch/keyboard.ts`, `couch/keyboard.test.ts`, `couch/game.ts`, `couch/game.test.ts`, `couch/index.ts`
- Modify: `packages/games/src/types.ts`, `packages/games/src/index.ts`, `packages/games/src/pong/index.ts`, `pong/look.ts`, `pong/scripts/Hud.ts`, `pong/systems/paddles.ts`, `pong/systems/ending.ts`, `pong/game.test.ts`, `apps/editor/src/App.vue` (imports and the two `LAYOUTS` uses), any other file importing a removed engine export (`grep -rn "defineSceneGame\|SceneGame\|LAYOUTS\|createKeyboard\|GameResult\|GameInstance\|Player\b" apps packages/games --include=*.ts --include=*.vue`)

**Interfaces:**
- Consumes: Task 2's `mount`, `Mounted`, `MountOptions`, `RenderContext`, `RenderHook`, `World`, `System`, `ScriptRegistry`, `SceneJson`, `readScene`, `InputOptions`, `Binding`, `Actions`, `KeyMap`, `normalizeKey`.
- Produces (exported from `packages/games` root via `couch/index.ts`):
  - `contract.ts`: revision 2's `packages/engine/src/contract.ts` verbatim (`git show a9b6d34:packages/engine/src/contract.ts`).
  - `layouts.ts`: `interface CouchLayout { actions: Actions; read(message: unknown, input: ActionWriter): void; keys: ReadonlyArray<KeyMap> }`; `const LAYOUTS: Record<ControllerLayout, CouchLayout>` — `tilt` (`{ tilt: "axis" }`), `dpad` (`up down left right a b`: `"button"`), `kart` (`steer: "axis"`, `gas brake item: "button"`), each `read` being revision 2's `feed` logic and `keys` unchanged; `function couchInput(layout: ControllerLayout, players: ReadonlyArray<Player>, owner: (player: Player, position: number) => string): InputOptions` — one binding per player, source `phoneSource(player.id)`, owner `owner(player, i)`, `read` = `LAYOUTS[layout].read`; `function phoneSource(playerId: string): string` → `` `phone:${playerId}` ``.
  - `keyboard.ts`: revision 2's `createKeyboard` + `KeyboardMessage`, verbatim, using `LAYOUTS[layout].keys` from `layouts.ts`.
  - `game.ts`: `class Couch { constructor(players: ReadonlyArray<Player>, end: (result: GameResult) => void) }` with `readonly players` and `end(result)` forwarding the first call only; `function couch(world: World): Couch` (= `world.service(Couch)`); `interface CouchGameOptions { id; name; minPlayers; maxPlayers; controller: ControllerLayout; owner?: (player: Player, position: number) => string /* default player.id */; scene: unknown; scripts; systems; maxDt: number; maxStep?: number; render?: MountOptions["render"] }`; `interface SceneGame extends GameDefinition { scene: SceneJson; scripts: ScriptRegistry; systems: Array<System>; play(ctx: GameContext, scene: SceneJson): GameInstance }`; `function defineCouchGame(opts: CouchGameOptions): SceneGame` — `readScene(opts.scene)` at define (non-JSON throws there); `play` = `mount(ctx.container, { scene, scripts, systems, maxDt, maxStep, render, input: couchInput(controller, ctx.players, owner), services: [new Couch(ctx.players, ctx.end)] })` → `{ input: (id, data) => m.send(phoneSource(id), data), stop: m.stop }`; `create(ctx) = play(ctx, game.scene)`.
- Pong: `owner: (_p, i) => (i === 0 ? "left" : "right")`; `paddles` reads `world.input(side).axis("tilt")` (no player lookup needed); `look.ts`/`Hud.ts` read `couch(world).players[...]`; `ending` uses `couch(world).players` and `couch(world).end`.

- [ ] **Step 1: Write failing tests.** `layouts.test.ts`: revision 2's layout tests (`git show a9b6d34:packages/engine/src/input.test.ts`), each building `new InputState(LAYOUTS[x].actions)` and calling `LAYOUTS[x].read`; plus `couchInput("tilt", [p1, p2], (_p, i) => (i ? "right" : "left"))` gives two bindings with sources `phone:p1`/`phone:p2` and owners `left`/`right`. `keyboard.test.ts`: revision 2's `createKeyboard` tests, imports changed. `game.test.ts`: `Couch.end` forwards only the first call; `couch(world)` returns the service; `defineCouchGame` with a non-JSON scene throws; with a fake container, `play` → `input("p1", { tilt: 0.5 })` reaches owner from `owner` (stub the browser globals as the engine's `mount.test.ts` does, and `await initPhysics()` before sending; WebGL is unavailable, so add an engine-internal-free seam: `defineCouchGame` takes an optional second arg `mountFn = mount` used by tests to capture the `MountOptions` and assert its `input.bindings`/`services`, and that `input("p1", d)` calls the returned `send("phone:p1", d)`). Pong `game.test.ts`: `createWorld({ …, input: couchInput("tilt", [p1, p2], pongOwner), services: [new Couch([p1, p2], end ?? (() => {}))] })`; `g.world.setInput(p1.id, d)` → `g.world.send(phoneSource(p1.id), d)`; all existing Pong assertions unchanged. Export `pongOwner` from `pong/index.ts` for this.

- [ ] **Step 2: Run** `cd packages/games && npx vp test` — FAIL.

- [ ] **Step 3: Implement** the couch layer, point `types.ts` at `couch/contract.ts`, export the couch layer from `index.ts` (`Couch`, `couch`, `couchInput`, `phoneSource`, `LAYOUTS`, `createKeyboard`, `defineCouchGame`, types `SceneGame`, `CouchGameOptions`, `CouchLayout`, `KeyboardMessage`), port Pong, switch the editor's imports of `GameInstance`, `GameResult`, `SceneGame`, `LAYOUTS`, `createKeyboard`, `normalizeKey` to `@couch/games` where they left the engine (`normalizeKey` stays imported from the engine). Launcher: types already come from `@couch/games`; fix anything else the grep finds.

- [ ] **Step 4: Run** `npm run ready` from the repo root — PASS (check, all tests, all builds). `npx vp lint`. `grep -rniE "player|score|tilt|dpad|kart|palette" packages/engine/src` prints nothing (fix test names/comments that slip). `grep -il rapier apps/gamepad/dist/assets/*` prints nothing.

- [ ] **Step 5: Commit**: "Couch layer: launcher format, phone layouts as bindings; Pong, launcher and editor on it".

---

### Task 4: Engine documentation

**Files:**
- Create: `packages/engine/docs/README.md` (index), `docs/getting-started.md`, `docs/concepts.md`, `docs/guides/scripts.md`, `docs/guides/systems-and-events.md`, `docs/guides/input.md`, `docs/guides/colliders.md`, `docs/guides/services.md`, `docs/guides/rendering.md`, `docs/guides/scenes.md`, `docs/api.md`
- Modify: `packages/engine/README.md`

**Interfaces:** Consumes the public API as exported by `packages/engine/src/index.ts` after Task 3 — read it, and the source of each export, as the single source of truth.

- [ ] **Step 1: Getting started.** Zero → running scene: install (`three`, `@dimforge/rapier3d-compat`, the engine), an `index.html` with a full-size `<div id="app">`, a scene built in code with `Object3D.toJSON()` (a camera, a light, a box node carrying a `Mover` script), the `Mover` script reading `world.input("player").axis("move")`, `keys("player", { a/d… })`, and `mount(container, { scene, scripts: { Mover }, systems: [], input: { actions: { move: "axis" }, bindings: [...] }, keyboard: true })`. Ends with "next steps" links. Every snippet uses only exported names with their real signatures.
- [ ] **Step 2: Concepts.** Node, scene (Three.js JSON, `userData.scripts`), script and lifecycle, params, runtime objects, system, world, frame order (copy the README's), events, input (source / message / binding / owner / action), services, colliders and contacts, the shell (`mount`).
- [ ] **Step 3: Guides**, each a task with a complete example: scripts with params and siblings (`get`), spawning/removing; systems and events (frame-order rules); input — keyboard, a custom source (e.g. the browser Gamepad API polled in a system or a `requestAnimationFrame` loop and fed through `send`), four owners on one source, two sources for one owner, buttons vs axes, `pressed`; colliders and contacts (shapes, groups, `updateMatrixWorld` note, normals); services (scores/HUD/host callbacks, e.g. an `onGameOver` service); rendering (`render` hook, post-processing, `maxDt`/`maxStep`); scenes (authoring by code or any tool that writes Three.js JSON, `readScene`/`writeScene`/`formatScene`, runtime flags, `checkScripts` errors).
- [ ] **Step 4: API reference** — every export of `index.ts`, grouped by module, with signature, one-line purpose and throws/defaults. Verify: a script listing the export names (`grep -oE "^export (\{[^}]*\}|(async )?function \w+|class \w+|const \w+|type \w+|interface \w+)" -r packages/engine/src`) — every name appears in `api.md`.
- [ ] **Step 5: README**: what the engine is (2–3 sentences), a 15-line quick example, links to the docs, and one section "In this repo" (the couch layer in `packages/games/src/couch`, `defineCouchGame`, the editor). Move nothing repo-specific elsewhere in the docs.
- [ ] **Step 6: Check** `grep -rniE "couch|pong|kart|launcher|phone|player" packages/engine/docs` prints nothing (`player` as an owner *name* in examples is fine only if the guide is clearly generic — prefer `"hero"`/`"left"`); `npx vp check` (formatting) passes.
- [ ] **Step 7: Commit**: "Engine docs: getting started, concepts, guides, API reference".

---

### Task 5: Repo docs, version, final check

**Files:**
- Modify: `GLOSSARY.md`, `ARCHITECTURE.md`, `FEATURES.md`, `package.json`, `package-lock.json`

- [ ] **Step 1: GLOSSARY** — update **Input**, **World**, **Layout** (now couch-layer bindings); add **Action**, **Source**, **Binding**, **Owner**, **Service**, **Couch layer**, **Mount**; keep existing couch terms.
- [ ] **Step 2: ARCHITECTURE** — packages table (`engine`: generic scene engine: scenes with scripts, Rapier contacts, actions/bindings input, `mount` shell; `games`: couch layer, registry and games); "Scene games" section: engine generic, couch layer adapts launcher format via `defineCouchGame`; input paragraph rewritten (phone messages → `phone:<id>` source → layout binding → owner actions).
- [ ] **Step 3: FEATURES** — reword **Input by action name**; add: "**Engine input bindings.** As a developer I want to declare my own actions and bind any input source to any owner (several owners on one controller, several controllers for one owner) so that the engine fits games that aren't couch games." "**Engine without players.** As a developer I want to mount a scene with no players or scores, passing my own services, so that the engine runs any kind of game." "**Engine docs.** As a developer I want a getting-started tutorial, concepts, guides and an API reference so that I can use the engine without reading its source."
- [ ] **Step 4: Version** — `npm version minor --no-git-tag-version` at the root → `0.5.0` in `package.json` and `package-lock.json`.
- [ ] **Step 5: Verify** `npm run ready` PASS and `npx vp lint` clean.
- [ ] **Step 6: Commit**: "Docs and version 0.5.0 for engine revision 3".
