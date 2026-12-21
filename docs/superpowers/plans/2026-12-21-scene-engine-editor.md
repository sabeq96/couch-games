# Scene Engine and Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small node/script/system engine (`@couch/engine`) with built-in colliders, a dev-only visual editor (`apps/editor`), and Pong rebuilt on them with identical play and look.

**Architecture:** Three.js `Object3D` is the node. A scene JSON builds a node tree; each node may carry one script (a class with `build/ready/update/destroy`). A world steps systems (plain functions, in substeps) then scripts (once per frame). `defineSceneGame` wraps a scene + scripts + systems into the launcher's unchanged `GameDefinition`. The editor is a Vue app on the dev server that edits scene JSON and saves it into the repo through a Vite dev-server plugin.

**Tech Stack:** TypeScript, Three.js 0.187 (`three/addons` OrbitControls, TransformControls), Vue 3 + Tailwind v4 + daisyUI (editor), Vite+ (`vp`), Vitest via `vite-plus/test`, npm workspaces.

**Spec:** `docs/superpowers/specs/2026-12-21-scene-engine-editor-design.md`

## Global Constraints

- Keep it simple (user's standing instruction): smallest mechanism that covers Pong and kart; no generality for games we don't have.
- Add dependencies only with the CLI (`npx vp add <pkg> --filter <workspace>`, `-D` for dev); scaffold with `npx vp create …`; read the library's official getting-started page first (CLAUDE.md). Vite+ docs: `node_modules/vite-plus/docs/`.
- `engine` imports nothing from the repo; `games` depends on `engine`; `editor` depends on `engine` + `games`; `launcher` depends on `games` only, through the unchanged `GameDefinition`.
- The editor is never built into the deploy; `build:pages` and `.github/workflows/pages.yml` are unchanged.
- Kart keeps working, untouched, on the current contract.
- Three.js version stays `^0.187.0` everywhere.
- `npm run ready` (`vp check`, all tests, all builds) passes at the end of every task.
- Naming follows `GLOSSARY.md`; new terms: Node, Script, System, Scene, World, Collider, Editor, Play mode.
- No model names in commits, code or docs.

## Review Focus

1. **A scene file that names an unknown script or param** (renamed in code after a save) → `parseScene` throws naming the node path and the bad name; the editor shows a red banner naming that node path instead of crashing. Test in Task 1 and Task 8.
2. **Pong ball at 1.5 × MAX_SPEED at 30 fps** must not tunnel through paddles or shields once detection moves to colliders. Ported tests in Task 6.
3. **Both balls leaving in the same substep** score once (old test). Ported in Task 6.
4. **`ctx.end` called more than once** (winner stays set every frame) → the launcher gets exactly one call. Test in Task 3.
5. **Editor draft in `localStorage` for a scene whose scripts changed** → loading the draft fails validation, the editor falls back to the saved scene and tells the user it dropped the draft. Test in Task 8.

---

## Engine API (shared reference for all tasks)

All exported from `@couch/engine` (`packages/engine/src/index.ts`).

```ts
// contract.ts — moved verbatim from packages/games/src/types.ts (Player, GameResult, GameContext,
// GameInstance, GameDefinition, ControllerLayout, TiltInput, DpadInput, KartButton, KartInput)

// scene.ts
type Vec3 = [number, number, number];
interface SceneNode {
  name: string; script?: string; params?: Record<string, ParamValue>;
  position?: Vec3; rotation?: Vec3 /* degrees */; scale?: Vec3; children?: Array<SceneNode>;
}
interface SceneFile { version: 1; nodes: Array<SceneNode> }
type ParamValue = number | string | boolean;
type ParamDefault = ParamValue | { choice: ReadonlyArray<string>; value: string };
function parseScene(json: unknown, scripts: ScriptRegistry): SceneFile;   // throws SceneError
function formatScene(scene: SceneFile, scripts: ScriptRegistry): string;  // stable text, drops defaults; see Task 1
class SceneError extends Error { path: string }                           // e.g. "Pong/Left paddle"

// script.ts
abstract class Script<P = Record<string, ParamValue>> {
  static params: Record<string, ParamDefault>;
  node: Object3D; params: P; world: World;   // world throws if read outside play
  build(): void; ready(): void; update(dt: number): void; destroy(): void;   // all no-ops by default
}
type ScriptClass = (abstract new () => Script<any>) & { params: Record<string, ParamDefault> };
type ScriptRegistry = Record<string, ScriptClass>;
function resolveParams(cls: ScriptClass, overrides?: Record<string, ParamValue>): Record<string, ParamValue>;
function scriptOf(node: Object3D): Script | undefined;                     // node.userData.script

// build.ts
interface BuiltScene { root: Object3D; scripts: Array<Script> }          // scripts in tree order
function buildScene(scene: SceneFile, registry: ScriptRegistry): BuiltScene; // runs build() only

// world.ts
type System = (world: World, dt: number) => void;
interface GameEvent { type: string }
interface WorldOptions {
  scene: SceneFile; scripts: ScriptRegistry; systems: Array<System>;
  players: Array<Player>; container?: HTMLElement; random?: () => number;
  maxStep?: number; end?: (result: GameResult) => void;
}
class World {
  readonly root: Object3D; readonly players: Array<Player>; readonly container: HTMLElement | undefined;
  all<T extends Script>(cls: abstract new () => T): Array<T>;
  first<T extends Script>(cls: abstract new () => T): T;        // throws if none
  input<T>(playerId: string): T | undefined;  setInput(playerId: string, data: unknown): void;
  emit(event: GameEvent): void;  events(): ReadonlyArray<GameEvent>;
  random(): number;
  end(result: GameResult): void;                                  // forwards once, ignores later calls
  spawn(script: string, params?: Record<string, ParamValue>, parent?: Object3D): Script;  // build()+ready()
  remove(node: Object3D): void;                                   // destroy() of its scripts, detach
  overlaps(groupA: string, groupB: string): Array<Overlap>;
  step(dt: number): void;   // systems × ceil(dt/maxStep) substeps, then scripts' update(dt) once, then drop events
  dispose(): void;          // destroy() on every script
}
function createWorld(opts: WorldOptions): World;                  // buildScene, then ready() in tree order

// collider.ts
class Collider extends Script<{ shape: "box" | "circle"; width: number; depth: number; radius: number; group: string }> {
  owner<T extends Script>(cls: abstract new () => T): T;          // nearest ancestor's script of cls; throws if none
}
interface Overlap { a: Collider; b: Collider; normal: { x: number; z: number }; depth: number }

// builtins.ts
class Shape extends Script   // params: shape box|sphere|cylinder|plane, width 1, height 1, depth 1, color "#cccccc"
class Light extends Script   // params: kind ambient|directional|point, color "#ffffff", intensity 1
class Camera extends Script  // params: fov 50; exposes `camera: PerspectiveCamera`
const builtinScripts: ScriptRegistry; // { Shape, Light, Camera, Collider }

// game.ts
interface SceneGameOptions {
  id: string; name: string; minPlayers: number; maxPlayers: number; controller: ControllerLayout;
  scene: SceneFile; scripts: ScriptRegistry; systems: Array<System>;
  maxDt: number; maxStep?: number;
  render?: (ctx: RenderContext) => RenderHook;   // replaces the default renderer.render(scene, camera)
}
interface RenderContext { renderer: WebGLRenderer; scene: Scene; world: World; camera: () => PerspectiveCamera }
interface RenderHook { resize(width: number, height: number): void; render(dt: number): void; dispose(): void }
interface SceneGame extends GameDefinition {
  scene: SceneFile; scripts: ScriptRegistry; systems: Array<System>;
  play(ctx: GameContext, scene: SceneFile): GameInstance;   // create(ctx) === play(ctx, this.scene)
}
function defineSceneGame(opts: SceneGameOptions): SceneGame;
```

Registries passed to `parseScene`/`buildScene`/`createWorld` are the game's own; the engine merges `builtinScripts` in (game names win nothing: a clash with a built-in name throws).

---

### Task 1: Engine workspace, contract move, scene file and params

**Files:**
- Create (via CLI): `packages/engine/` with `npx vp create vite:library --directory packages/engine` (match `packages/net` layout: `package.json` name `@couch/engine`, `exports` `"./src/index.ts"`, `tsconfig.json`, `vite.config.ts`)
- Create: `packages/engine/src/contract.ts`, `scene.ts`, `script.ts`, `index.ts`, `scene.test.ts`
- Modify: `packages/games/src/types.ts` → `export * from "@couch/engine"`'s contract types only (`export type { … } from "@couch/engine"`)
- Modify: `packages/games/package.json` via `npx vp add @couch/engine --filter @couch/games`

**Interfaces:**
- Produces: `contract.ts` types, `SceneFile`, `SceneNode`, `ParamValue`, `ParamDefault`, `parseScene`, `formatScene`, `SceneError`, `Script`, `ScriptClass`, `ScriptRegistry`, `resolveParams`, `scriptOf` (see Engine API).

- [ ] **Step 1: Install and scaffold**

Run: `npm ci`, then the `vp create` above, then `npx vp add three --filter @couch/engine` and `npx vp add -D @types/three --filter @couch/engine` (same versions as games: `three@^0.187.0`, `@types/three@^0.187.0`). Delete scaffold sample code.

- [ ] **Step 2: Write failing tests in `scene.test.ts`**

Test registry: `class Spin extends Script { static params = { speed: 1, label: "x", on: true, tint: "#ff0000", side: { choice: ["left", "right"], value: "left" } } }`.

- `resolveParams(Spin)` → `{ speed: 1, label: "x", on: true, tint: "#ff0000", side: "left" }`.
- `resolveParams(Spin, { speed: 3, side: "right" })` → speed 3, side "right".
- `parseScene` throws `SceneError` with `path === "Root/Child"` and message containing `"Nope"` for an unknown script `"Nope"` on node `Child` under `Root`.
- throws for unknown param `{ fast: 1 }` (message contains `"fast"`), for a wrong type (`speed: "3"`), and for a choice value not in the list (`side: "up"`).
- throws for `version !== 1` and for a node without a string `name`.
- accepts a node with no script and no params; accepts built-in script names.
- `formatScene` output: 2-space indent, trailing newline, keys in order `name, script, params, position, rotation, scale, children`; omits `position`/`rotation` equal to `[0,0,0]`, `scale` equal to `[1,1,1]`, empty `params`, empty `children`, and any param equal to its default. Round trip: `parseScene(JSON.parse(formatScene(s)))` deep-equals `s` minus omitted defaults.

- [ ] **Step 3: Run** `npx vp test packages/engine` → FAIL (modules missing).

- [ ] **Step 4: Implement `contract.ts` (moved verbatim), `script.ts`, `scene.ts`, `index.ts`**

Param type rules: number/string/boolean by `typeof` the default; a string default starting with `#` is a colour (any string accepted); `{ choice, value }` is a choice. `formatScene` uses the registry to drop default-valued params.

- [ ] **Step 5: Run** `npx vp test packages/engine` → PASS; `npm run ready` → PASS (games still compile via re-exported types).

- [ ] **Step 6: Commit** `git add packages/engine packages/games package-lock.json && git commit -m "Add @couch/engine with scene files, params and game contract"`

---

### Task 2: Building scenes and built-in scripts

**Files:**
- Create: `packages/engine/src/build.ts`, `builtins.ts`, `build.test.ts`
- Modify: `packages/engine/src/index.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `buildScene`, `BuiltScene`, `Shape`, `Light`, `Camera`, `builtinScripts`. (`Collider` is added to `builtinScripts` in Task 4.)

- [ ] **Step 1: Write failing tests in `build.test.ts`**

- A scene `Root` (no script) → child `A` (script `Rec`, position `[1,2,3]`, rotation `[0,90,0]`, scale `[2,2,2]`) → child `B` (script `Rec`). `buildScene` returns `root` whose single child is named `Root`; `A.position` equals `(1,2,3)`, `A.rotation.y` ≈ `Math.PI/2`, `A.scale.x === 2`; `scripts` is `[A's, B's]` in tree order; `scriptOf(A)` is the `Rec` instance with `node === A` and resolved params.
- `Rec.build` records call order: `["A", "B"]`; `ready`/`update` are not called.
- Reading `script.world` after `buildScene` throws an error mentioning "play".
- `Shape` with `shape: "box", width: 2` adds one `Mesh` child whose geometry is a `BoxGeometry` with `parameters.width === 2` and material colour from `color`.
- `Light` with `kind: "point"` adds a `PointLight` child with the given intensity; `Camera` exposes a `PerspectiveCamera` with `fov === params.fov`.
- A game registry entry named `"Shape"` → throws (clash with built-in).

- [ ] **Step 2: Run** `npx vp test packages/engine` → FAIL.

- [ ] **Step 3: Implement `buildScene(scene, registry)` in `build.ts` and the three built-ins in `builtins.ts`**

The scene's top-level nodes become children of a fresh `Object3D` returned as `root`. Each script instance is stored on `node.userData.script`.

- [ ] **Step 4: Run** tests → PASS; `npm run ready` → PASS.

- [ ] **Step 5: Commit** `git commit -m "Build scene trees and add Shape, Light and Camera scripts"` (add the touched paths).

---

### Task 3: World: lifecycle, frame order, queries, input, events, spawn, end

**Files:**
- Create: `packages/engine/src/world.ts`, `world.test.ts`
- Modify: `packages/engine/src/index.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `World`, `createWorld`, `System`, `GameEvent`, `WorldOptions`.

- [ ] **Step 1: Write failing tests in `world.test.ts`**

Use a `log: Array<string>` shared by a test script `Probe` and test systems.

- `createWorld` calls `build` for every node, then `ready` for every node, in tree order (`["build A","build B","ready A","ready B"]`).
- `step(0.05)` with `maxStep: 0.02` runs each system 3 times with `dt === 0.05/3` each, in listed order, then each script's `update` once with `dt === 0.05`; log shows all system calls before any update.
- Without `maxStep`, systems run once with the full `dt`.
- Event emitted by a system in frame 1 is in `events()` during that frame's script `update`; `events()` is empty in frame 2's systems and updates. Event emitted by a script's `update` in frame 1 is seen by frame 2's systems and updates, not in frame 3.
- `all(Probe)` returns instances in tree order; `first(Missing)` throws.
- `setInput("p1", { tilt: 0.5 })` then `input("p1")` deep-equals it; `input("p2")` is `undefined`.
- `random` option is used by `world.random()`; default is `Math.random`.
- `end(result)` called 3 times → the `end` option is called once with the first result. (Review Focus 4)
- `spawn("Probe", { n: 2 }, parentNode)` adds a node named `"Probe"` under `parentNode` (default `root`), calls its `build` then `ready`, and it appears in `all(Probe)`; `remove(node)` calls `destroy` on it and its descendants' scripts, detaches it, and it no longer appears in `all`.
- `dispose()` calls `destroy` on every remaining script once.
- `script.world` is readable in `ready`.

- [ ] **Step 2: Run** → FAIL.

- [ ] **Step 3: Implement `World` and `createWorld` in `world.ts`**

Queries walk `root` with `traverse` and `scriptOf` (no index; object counts are small). Events: two arrays, `current` (being emitted into) and `visible` (what `events()` returns); `step` swaps so systems' emits this frame are visible to this frame's `update`, scripts' emits are visible next frame; drop after `update`. Leave `overlaps` throwing `"not implemented"` until Task 4.

- [ ] **Step 4: Run** → PASS; `npm run ready` → PASS.

- [ ] **Step 5: Commit** `git commit -m "Add World: frame order, queries, input, events, spawn and end"`

---

### Task 4: Colliders and overlaps

**Files:**
- Create: `packages/engine/src/collider.ts`, `collider.test.ts`
- Modify: `packages/engine/src/world.ts` (`overlaps`), `builtins.ts` (register `Collider`), `index.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `Collider` (params defaults: `shape: { choice: ["box","circle"], value: "box" }`, `width: 1`, `depth: 1`, `radius: 0.5`, `group: "default"`), `Collider.owner(cls)`, `Overlap`, `World.overlaps`.

- [ ] **Step 1: Write failing tests in `collider.test.ts`**

Shapes are flat on x/z at the node's world position; sizes are multiplied by the node's world scale (x for width/radius, z for depth); rotation is ignored.

- Two boxes `width 2, depth 2` at x=0 and x=1.5 → one overlap; `normal` `{x:-1, z:0}` (from b to a when a is at 0), `depth` 0.5.
- Boxes exactly touching (x=0 and x=2) → overlap with `depth` 0 (touching counts, matching Pong's inclusive checks).
- Boxes at x=0 and x=2.01 → none.
- Circles r=1 at (0,0) and (1.5,0) → overlap, depth 0.5, normal `{x:-1,z:0}`; at distance 2.01 → none.
- Box `2×2` at origin and circle r=0.5 at (1.4, 1.4) → none (corner gap); at (1.2, 0) → overlap, normal `{x:-1, z:0}`.
- A collider under a parent scaled by 0.01 with `width 100` behaves as width 1.
- `overlaps("a","b")` returns pairs with `a.params.group === "a"`; `overlaps("kart","kart")` lists each unordered pair once and never a collider with itself.
- Positions moved by a system during substeps are seen by `overlaps` in the next substep (no stale world matrices).
- `hit.a.owner(Ball)` returns the parent's `Ball` script; a collider whose ancestors have no `Ball` → throws.
- `Collider.build` adds a wireframe child flagged `userData.editorOnly = true`; `createWorld` sets every `editorOnly` object `visible = false`.

- [ ] **Step 2: Run** → FAIL.

- [ ] **Step 3: Implement `Collider` and `World.overlaps`**

Read world positions with `node.updateWorldMatrix(true, false)` then `getWorldPosition`/`getWorldScale`. Box–box: axis overlap on x and z, push-out along the axis of least overlap. Circle–circle: centre distance. Box–circle: closest point on the box to the circle centre (centre inside the box → push along the least-overlap axis). Brute force over all pairs.

- [ ] **Step 4: Run** → PASS; `npm run ready` → PASS.

- [ ] **Step 5: Commit** `git commit -m "Add Collider and World.overlaps"`

---

### Task 5: Game shell and engine guide

**Files:**
- Create: `packages/engine/src/game.ts`, `game.test.ts`, `packages/engine/README.md`
- Modify: `packages/engine/src/index.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `defineSceneGame`, `SceneGame`, `SceneGameOptions`, `RenderContext`, `RenderHook`.

- [ ] **Step 1: Write failing tests in `game.test.ts`** (no WebGL in tests: `defineSceneGame` takes an internal `createRenderer` seam; tests pass a stub with `setSize`, `setPixelRatio`, `render`, `dispose`, `domElement`)

- `defineSceneGame(opts)` returns a `GameDefinition` with the same `id/name/minPlayers/maxPlayers/controller`, plus `scene/scripts/systems`.
- `create(ctx)` parses `opts.scene` (a scene with an unknown script throws `SceneError` at `defineSceneGame` time, so a broken scene fails tests on import).
- `play(ctx, otherScene)` builds `otherScene`, not `opts.scene`.
- `instance.input("p1", data)` → `world.input("p1")` equals `data` (expose the world for tests via `instance` cast or a test-only getter).
- Frame loop: with a fake `requestAnimationFrame` advancing 100 ms, `world.step` receives `maxDt` (clamped); first frame `dt === 0`.
- `ctx.end` is reached through `world.end` once.
- `stop()` cancels the frame, calls `world.dispose()`, the render hook's `dispose`, removes the canvas from `ctx.container`, disconnects the resize observer.
- Default render (no hook): uses the first `Camera` script's camera; renders `world.root`.

- [ ] **Step 2: Run** → FAIL.

- [ ] **Step 3: Implement `game.ts`**

Canvas fills `ctx.container` (`display:block; width:100%; height:100%`), `WebGLRenderer({ antialias: true })`, pixel ratio `Math.min(devicePixelRatio, 1.5)`, `ResizeObserver` → `renderer.setSize`, camera aspect, `hook.resize`. A `Scene` holds `world.root`. Loop: `dt = min((now-last)/1000, maxDt)`, `world.step(dt)`, then `hook.render(dt)` or `renderer.render(scene, camera)`.

- [ ] **Step 4: Run** → PASS.

- [ ] **Step 5: Write `packages/engine/README.md`**

Sections, short, with code snippets from the real API: Concepts (node, script, system, scene, world, events, colliders, game shell); Frame order (systems in substeps → scripts' `update` once → events dropped); How to: add a game, add a script with params, add a system, react to an overlap, emit/read events, spawn/remove, test a game headlessly with `createWorld`, use the editor (`npm run dev`, port 5175); The rules (visuals in `build()`, behaviour in `ready/update`; rules across nodes in systems; never look nodes up by name, use script queries and params; effects listen to events; scene stores only non-defaults; colliders detect, systems respond; player-dependent looks in `ready()`). Pong worked example section is a stub filled in Task 7.

- [ ] **Step 6: Run** `npm run ready` → PASS. **Commit** `git commit -m "Add game shell and engine guide"`

---

### Task 6: Pong gameplay on the engine (headless)

**Files:**
- Create: `packages/games/src/pong/scene.json`, `pong/scripts/Match.ts`, `Paddle.ts`, `Ball.ts`, `PowerUp.ts`, `pong/systems/paddles.ts`, `serve.ts`, `ballMotion.ts`, `bounces.ts`, `powerups.ts`, `scoring.ts`, `ending.ts`, `pong/scripts/index.ts` (registry), `pong/systems/index.ts` (ordered list), `pong/game.test.ts`
- Modify: `pong/rules.ts` → keep only constants and pure helpers (`FIELD`, `PADDLE`, `BALL`, `SHIELD`, `WIN_SCORE`, `SERVE_DELAY`, `BASE_SPEED`, `SPEED_UP_PER_SECOND`, `MAX_SPEED`, `ballSpeed`, `tiltToPaddleY`, plus `paddleHeight(effects, side)`, `toWorldX/Z`, `fromWorldX/Z` with `S = 0.01`); `PongMatch` stays until Task 7 deletes it (old renderer still uses it).

**Interfaces:**
- Consumes: Engine API.
- Produces (used by Task 7 visuals and the tests):
  - `Match` script (on root node `Pong`): `score: Record<Side, number>`, `effects: Record<Side, Effects>`, `serveTimer: number`, `sinceServe: number`, `spawnTimer: number`, `endIn: number | null`, `get winner(): Side | null`, `get paused(): boolean` (winner set or `serveTimer > 0`).
  - `Paddle` script, params `side: choice left|right`: `target: number` (field units), `get y()/set y()` (field units over `node.position.z`), child `Hitbox` collider group `"paddle"` `width 0.12 depth 0.8`; `paddles` system sets `Hitbox` `scale.z` to `paddleHeight/PADDLE.height`.
  - `Ball` script, params `bonus: false`: `vx, vy` (field units/s), `hitter: Side | null`, `boosted`, `owner: Side | null`, `hits`, `active` (bonus ball starts inactive), `get/set x, y` (field units over `node.position.x/z`), `reset()`; child collider group `"ball"` box `0.12×0.12`.
  - `PowerUp` script (one node, inactive until spawned — keeps its light in the scene, as today): `kind`, `age`, `active`; collider group `"powerup"` circle `radius 0.28`.
  - Shield colliders: one node per side, `Shield` script params `side`, collider group `"shield"` box `0.06 × SHIELD.height*S`, active only while `effects[side].shield` is set (`bounces` skips inactive ones).
  - Events (same shapes as today's `MatchEvent`): `hit`, `point`, `pickup`, `shieldSave`.
  - Systems order (`systems/index.ts`): `paddles, serve, ballMotion, bounces, powerups, scoring, ending`. Every system after `serve` returns early while `match.paused`.

- [ ] **Step 1: Write `scene.json`**

Nodes: `Pong` (Match) → `Left paddle` (Paddle side left, position x = `toWorldX(PADDLE.inset + PADDLE.width/2)`) with child `Hitbox` (Collider); `Right paddle` likewise; `Ball` (+ `Hitbox`); `Bonus ball` (Ball bonus true, + `Hitbox`); `Power-up` (PowerUp + collider); `Left shield`, `Right shield` (Shield + collider) at `toWorldX(SHIELD.x[side])`. All values in world units. Visual-only nodes (arena, camera, lights) come in Task 7.

- [ ] **Step 2: Port `rules.test.ts` into `game.test.ts`**

Helper `pong(random = () => 0.5)` → `createWorld({ scene, scripts, systems, players: [p1, p2], random, maxStep: 1/120 })` returning `{ world, match, paddle(side), ball, bonus, powerUp, events: () => collected events }` (collect events with a tiny test system appended to the list). Every `it` in today's `rules.test.ts` gets a counterpart with the same name and the same expected values; setup writes directly to script state (`ball.x = …; ball.vx = …`, `paddle("left").y = …`, `match.effects.left.big = 3`), and `m.update(dt)` becomes `world.step(dt)`. Use `toBeCloseTo(v, 9)` where a position round-trips through world units. Known, accepted difference: after the serve delay the ball moves the whole substep (old code moved only the leftover, ≤ 1/120 s); if a ported assertion depends on that, adjust it and say so in the commit message. Also keep `ballSpeed`/`tiltToPaddleY` tests as they are. Add: unknown `tilt` input shapes are ignored; `ending` calls `world.end` once, 1000 ms after the winning point, with scores winner first.

- [ ] **Step 3: Run** `npx vp test packages/games` → new tests FAIL.

- [ ] **Step 4: Implement scripts and systems**

Move logic from `PongMatch.step` and its private methods into the systems one-to-one, in the same order: `paddles` (input tilt → `target`, easing and clamp), `serve` (timer, serve), `ballMotion` (speed, boost, walls, both balls), `bounces` (`world.overlaps("ball","paddle")` and `("ball","shield")` with today's direction checks, angle, effects spending, `hit`/`shieldSave` events, bonus hit counting), `powerups` (spawn timer, pickup via `overlaps("ball","powerup")` for a ball with a hitter, lifetime, multiball activates `Bonus ball`), `scoring` (out sides, one point per substep, resets), `ending` (count `endIn`, `world.end`). `PongMatch` is not used by any new code.

- [ ] **Step 5: Run** → PASS (new and old tests); `npm run ready` → PASS.

- [ ] **Step 6: Commit** `git commit -m "Pong gameplay as scripts and systems"`

---

### Task 7: Pong visuals, switch over, delete the old code

**Files:**
- Create: `pong/scripts/Arena.ts`, `CourtCamera.ts`, `Sparks.ts`, `Trail.ts`, `Hud.ts` (and visuals inside `Paddle`, `Ball`, `PowerUp`, `Shield` `build/ready/update`), `pong/render.ts` replaced by a bloom render hook `pong/bloom.ts`
- Modify: `pong/index.ts` → `defineSceneGame({ id: "pong", name: "Pong", minPlayers: 2, maxPlayers: 2, controller: "tilt", scene, scripts, systems, maxDt: 1/30, maxStep: 1/120, render: bloom })`; `packages/games/src/index.ts` also exports `sceneGames: Array<SceneGame> = [pong]`
- Delete: `PongMatch` from `rules.ts`, `rules.test.ts` (its cases now live in `game.test.ts`), old `render.ts`, `arena.ts`, `fx.ts`, `hud.ts` once their code has moved
- Modify: `packages/engine/README.md` Pong example section

**Interfaces:**
- Consumes: Task 6 scripts/events; `RenderContext`/`RenderHook`.
- Produces: `pong: SceneGame`, `sceneGames`.

- [ ] **Step 1: Capture baseline screenshots (old code)**

Create an uncommitted page `apps/launcher/pong-shot.html` + `pong-shot.ts` that mounts `pong.create` into a full-window div with two fake players (palette colours 0 and 1, names "Ann", "Bob"). With the launcher dev server running, a Playwright script in the scratchpad opens it at 1280×720 and 390×844, waits 500 ms (inside the serve delay, so the frame is static), and saves `before-tv.png`, `before-phone.png` to the scratchpad.

- [ ] **Step 2: Move visuals into scripts**

| Old | New |
|---|---|
| `arena.ts` `buildArena` (floor, walls, lines, wall flash on bounce) | `Arena` script `build()`; flash reacts to events in `update` |
| `render.ts` camera fit (fov 40, 58° elevation, margins) + shake | `CourtCamera` script; `update` fits on size change, shakes on `hit`/`point` |
| `render.ts` paddle mesh, light, aura, shield, pulse | `Paddle` / `Shield` `build()` (neutral `NO_COLOR`), player colours applied in `ready()` |
| ball/bonus meshes and lights, colour by hitter | `Ball` `build()`/`update()` |
| power-up puck, rim, symbol sprite, light, fade | `PowerUp` `build()`/`update()` |
| `fx.ts` `Sparks`, `Trail` | `Sparks`, `Trail` scripts (nodes in the scene), reading `hit`/`shieldSave`/`point` events |
| `hud.ts` DOM overlay (names, score, banners, effect indicators) | `Hud` script; DOM created in `ready()` under `world.container`, removed in `destroy()` |
| `EffectComposer` + `UnrealBloomPass` + `OutputPass`, bloom boost on point | `bloom.ts` render hook; reads `point` events through the world |

Light positions, distances and intensities keep their current world-unit values. Add `Camera`-like nodes, lights and the arena to `scene.json`.

- [ ] **Step 3: Switch `index.ts` to `defineSceneGame`, delete the old files**

- [ ] **Step 4: Verify**

`npm run ready` → PASS. Re-run the Step 1 page and script against the new `pong` → `after-tv.png`, `after-phone.png`; compare with the baseline by eye (send both pairs to the user). Then delete `apps/launcher/pong-shot.*`. Open the launcher in a browser with two phones (or the user does): a full match plays and the summary shows.

- [ ] **Step 5: Fill in the README's Pong example** (scene tree, scripts, systems list, one system and one script shown). **Commit** `git commit -m "Pong rendered by its scripts on the engine; remove the old renderer"`

---

### Task 8: Editor app: scaffold, save plugin, scene document and drafts

**Files:**
- Create (via CLI): `npx vp create vite:application --directory apps/editor -- --template vue-ts`; add `tailwindcss`, `@tailwindcss/vite`, `daisyui`, `@couch/engine`, `@couch/games`, `three` with `npx vp add …` (dev: `@types/three`, `@vitejs/plugin-vue`, `vue-tsc` as the gamepad has them)
- Create: `apps/editor/savePlugin.ts`, `apps/editor/src/doc.ts`, `doc.test.ts`, `apps/editor/src/draft.ts`, `draft.test.ts`
- Modify: `apps/editor/vite.config.ts` (port 5175, `strictPort`, plugins `vue()`, `tailwindcss()`, `savePlugin()`), `apps/editor/package.json` scripts: `"dev": "vp dev"`, `"build": "vue-tsc -b"` (type-check only, no bundle), `"test": "vp test"`; root `package.json` `dev` script adds `--filter ./apps/editor`

**Interfaces:**
- Consumes: Engine API, `sceneGames` from `@couch/games`.
- Produces:
  - `type NodePath = Array<number>` (indices from the scene's top level).
  - `doc.ts`: `getNode(s, path)`, `addNode(s, parent: NodePath | null, node): { scene, path }`, `removeNode(s, path)`, `duplicateNode(s, path): { scene, path }` (copy named `"<name> copy"`, placed after the original), `moveNode(s, from, toParent: NodePath | null, index): { scene, path }` (refuses moving into its own subtree), `updateNode(s, path, patch: Partial<SceneNode>)`. All pure, return new scenes.
  - `class History { constructor(initial: SceneFile); get current(); push(s); undo(): SceneFile; redo(): SceneFile; canUndo; canRedo }` (limit 100 snapshots).
  - `draft.ts`: `loadDraft(gameId, scripts): { scene: SceneFile; dropped: boolean } | null`, `saveDraft(gameId, scene)`, `clearDraft(gameId)`; key `couch-editor:<gameId>`; an invalid draft (`parseScene` throws) is removed and returns `{ scene: <null>, dropped: true }` → caller falls back to the saved scene (Review Focus 5).
  - Save endpoint: `POST /__editor/save` body `{ game: string, text: string }` → writes `text` to `packages/games/src/<game>/scene.json`. The browser produces `text` with `formatScene(scene, game.scripts)` (the plugin runs in Node and must not import games). `game` must match `^[a-z0-9-]+$`, the directory must exist, and `text` must parse as JSON, else `400`. Returns `204`.

- [ ] **Step 1: Confirm Vite+ supports `configureServer`**

Read `node_modules/vite-plus/docs/` for plugins/dev server. If `configureServer` middleware works (try a throwaway `GET /__editor/ping` → 200), continue. If not, stop and implement Save as a JSON download instead, and note it in the commit.

- [ ] **Step 2: Write failing tests `doc.test.ts`, `draft.test.ts`** (each function's happy path, plus: removing the selected path's parent, duplicate of a node with children copies them, `moveNode` into own child throws, undo/redo walk, `push` after undo drops the redo branch, invalid draft returns `dropped: true` and clears the key)

- [ ] **Step 3: Run** `npx vp test apps/editor` → FAIL. **Step 4: Implement.** **Step 5: Run** → PASS.

- [ ] **Step 6: Save plugin**

`savePlugin(): Plugin` with `apply: "serve"`; resolve the repo root from the config file location; validate as above; write with `fs.writeFile`. Manual check: `curl -X POST localhost:5175/__editor/save -d '{"game":"../x","text":"{}"}'` → 400; a valid body rewrites `pong/scene.json` with identical content (git shows no diff).

- [ ] **Step 7:** `npm run ready` → PASS (editor type-checks, no bundle; `build:pages` untouched). **Commit** `git commit -m "Add editor app with scene document, drafts and dev save endpoint"`

---

### Task 9: Editor UI

**Files:**
- Create: `apps/editor/src/App.vue`, `components/TopBar.vue`, `SceneTree.vue`, `Inspector.vue`, `Viewport.vue`, `apps/editor/src/viewport.ts` (Three.js side: renderer, `OrbitControls`, `TransformControls`, picking)
- Modify: `apps/editor/src/main.ts`, `style.css` (Tailwind + daisyUI like the launcher)

**Interfaces:**
- Consumes: Task 8 `doc.ts`, `History`, drafts, save endpoint; `buildScene`, `formatScene`, `scriptOf`, `builtinScripts`; `sceneGames`.
- Produces: an editor state object `{ game: SceneGame, history: History, selected: NodePath | null, dirty: boolean }` in `App.vue` that Task 10 reads.

- [ ] **Step 1: Layout as in the spec sketch**: top bar (game picker from `sceneGames`, undo, redo, Save, Play + player count 1–4, "unsaved" badge), left scene tree, centre viewport, right inspector.

- [ ] **Step 2: Viewport**

Every history change rebuilds the tree with `buildScene` (scenes are small) and maps each built `Object3D` back to its `NodePath` (set `userData.path` while building in the editor). Editor-only wireframes are visible. Click selects (raycast, walk up to the nearest object with `userData.path`). `TransformControls` attached to the selection; W/E/R switch mode; on drag end, write position/rotation (degrees)/scale into the doc with `updateNode` and `history.push`. A build error (bad script/param) shows the node path in a red banner instead of the 3D view.

- [ ] **Step 3: Scene tree**: expand/collapse, select, double-click rename, drag to reparent (`moveNode`), Delete key, Ctrl+D duplicate, "+ Add node" menu listing the game's scripts, the built-ins and "Empty" (adds under the selection, or top level).

- [ ] **Step 4: Inspector**: name, position, rotation, scale (number inputs), script select, one field per param from `resolveParams` (number input, text input, checkbox, colour input for `#` strings, select for choices). Changing a field pushes history.

- [ ] **Step 5: Keyboard and persistence**: Ctrl+Z / Ctrl+Shift+Z, Ctrl+S → `POST /__editor/save`, then `clearDraft`; every history change `saveDraft`; on load use `loadDraft` and show a toast if `dropped`.

- [ ] **Step 6: Verify in a browser** (Playwright at 1280×800 in the scratchpad): open `localhost:5175`, Pong loads, select `Ball`, change its x in the inspector, Ctrl+S → `git diff packages/games/src/pong/scene.json` shows only that change; Ctrl+Z restores; reload keeps an unsaved edit. Send a screenshot to the user. `npm run ready` → PASS.

- [ ] **Step 7: Commit** `git commit -m "Editor: viewport, scene tree, inspector, undo and save"`

---

### Task 10: Editor Play mode with keyboard players

**Files:**
- Create: `apps/editor/src/keyboardPlayers.ts`, `keyboardPlayers.test.ts`
- Modify: `App.vue`, `Viewport.vue` (play container)

**Interfaces:**
- Consumes: `SceneGame.play`, `PLAYER_COLORS` from `@couch/games`, editor state from Task 9.
- Produces: `createKeyboardPlayers(layout: ControllerLayout, count: number): { players: Array<Player>; keydown(key: string): void; keyup(key: string): void; tick(dt: number): Array<{ playerId: string; data: unknown }> }`. Players: ids `p1..p4`, names `Player 1..4`, `index` 0-based, `color: PLAYER_COLORS[index]`.

- [ ] **Step 1: Write failing tests**

- Tilt: P1 keys `w` (toward −1) / `s` (toward +1), P2 `ArrowUp` / `ArrowDown`; while held, tilt moves toward ±1 at 4 per second; released, back toward 0 at the same rate; `tick` returns `{ tilt }` for every player each tick. Holding `w` for 0.1 s → P1 tilt −0.4; for 1 s → −1 (clamped).
- D-pad: P1 arrows → `{ dpad }`, `Enter` → `{ button: "a" }`, `Escape` → `{ button: "b" }`, emitted once per keydown from `tick`.
- `kart` layout → `createKeyboardPlayers` throws "not supported yet".
- Keys for players beyond `count` are ignored.

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.

- [ ] **Step 5: Wire Play/Stop**

Play: hide the edit viewport, call `game.play({ container, players, end }, history.current)`, forward `tick` output to `instance.input` each animation frame, keyboard listeners on `window`. Stop (button or when `end` fires, showing the result scores in a toast): `instance.stop()`, show the edit viewport again; the document is unchanged. Editing UI is disabled while playing.

- [ ] **Step 6: Verify in a browser**: Play Pong with 2 players, hold `w` and `ArrowDown`, paddles move; a point scores; Stop returns to the editor with the scene unchanged. `npm run ready` → PASS.

- [ ] **Step 7: Commit** `git commit -m "Editor Play mode with keyboard players"`

---

### Task 11: Project docs and final check

**Files:**
- Modify: `ARCHITECTURE.md`, `GLOSSARY.md`, `FEATURES.md`

- [ ] **Step 1: `ARCHITECTURE.md`**: packages list adds `packages/engine` and `apps/editor` (dev-only, never deployed); dependency rule as in Global Constraints; replace "Games are pure" with "Games are scenes": node/script/system model, frame order, colliders detect and systems respond, link to `packages/engine/README.md`; Deploy section notes the editor is excluded.

- [ ] **Step 2: `GLOSSARY.md`**: rows for Node, Script, System, Scene, World, Event, Collider, Editor, Play mode (one or two lines each, matching the engine README).

- [ ] **Step 3: `FEATURES.md`**: developer stories: "As a developer I want to open a game's scene in the editor so that I can see and select every object"; "…add, move, rotate, scale, rename, duplicate and delete nodes, and edit script parameters…"; "…save the scene into the repo with Ctrl+S…"; "…undo and redo…"; "…keep unsaved edits across reloads…"; "…press Play and try the scene with keyboard players…".

- [ ] **Step 4: Final verification**: `npm run ready` → PASS; `npm run build:pages` → PASS and `apps/launcher/dist` contains no editor files (`ls apps/launcher/dist` shows only launcher assets and `gamepad/`); `npm run dev` starts launcher, gamepad and editor.

- [ ] **Step 5: Commit** `git commit -m "Docs: engine, editor and scene model"`
