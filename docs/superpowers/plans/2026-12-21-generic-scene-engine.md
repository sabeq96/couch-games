# Generic Scene Engine Implementation Plan (revision 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `@couch/engine` from a Pong-shaped runtime into a generic one: scenes are any Three.js object tree in Three.js's own JSON, nodes carry several scripts, Rapier detects collisions of any shape, and games read a generic input system. Pong keeps its play and look; the editor edits Three.js objects generically and can play the scene.

**Architecture:** `readScene` turns Three.js JSON into an `Object3D` tree with `ObjectLoader`; `buildScene` attaches the scripts listed in each node's `userData.scripts` and runs their `build()`. Whatever a script adds is marked runtime (`userData.runtime = true`) and is never saved. `Collider` is the only built-in script. It keeps a Rapier shape in step with its node, and `world.contacts(a, b)` runs Rapier's shape-vs-shape contact query over the pairs. There are no rigid bodies and no stepping. Layouts in the engine turn device messages into `axis`/`held`/`pressed`. The editor's document is the Three.js JSON: each edit parses it, changes the `Object3D` tree, and serialises it again with `toJSON()`.

**Tech Stack:** TypeScript, Three.js ^0.187.0 (`ObjectLoader`, `Object3D.toJSON`), `@dimforge/rapier3d-compat` (detection only), Vue 3 + Tailwind v4 + daisyUI (editor), Vite+ (`vp`), Vitest via `vite-plus/test`.

**Spec:** `docs/superpowers/specs/2026-12-21-generic-scene-engine-design.md` (revision 2). Revision 1 (`2026-12-21-scene-engine-editor-design.md`) applies wherever the revision 2 spec says nothing.

**Starting point:** branch `claude/optimistic-shannon-p10c4z`. Revision 1 tasks 1–8 are done: engine, Pong on the engine, and editor doc/history/drafts/save plugin. Commit `5b08a38` holds an unreviewed editor UI work in progress (App.vue, TopBar, SceneTree, Inspector, Viewport, viewport.ts). That commit currently fails `vp check` (formatting) and `vue-tsc` (`viewport.ts:101-102`, parameter properties under `erasableSyntaxOnly`). Task 5 fixes both.

## Global Constraints

- Keep it simple (user's standing instruction). No wrapper per Three.js class: if Three.js has it, use it as is.
- Add dependencies only with the CLI (`npx vp add <pkg> --filter <workspace>`), after reading the library's official getting-started page (CLAUDE.md). Rapier goes into `@couch/engine` only: `npx vp add @dimforge/rapier3d-compat --filter @couch/engine`, or whatever package the official JS getting-started page recommends for bundlers.
- Dependency rule: `engine` imports nothing from the repo. `games` depends on `engine`. `editor` depends on `engine` and `games`. `launcher` depends on `games` through the unchanged `GameDefinition`. `apps/gamepad` must not pull Rapier into its bundle: it imports types only from `@couch/games`, and step 2.6 checks this.
- The editor is never deployed: `build:pages` and `.github/workflows/pages.yml` are unchanged.
- Kart and the phone protocol are untouched.
- Three.js stays `^0.187.0`.
- `npm run ready` passes at the end of every task. Use npm 11: `PATH=/tmp/claude-0/s/497439772196/scratchpad/npm11/node_modules/.bin:$PATH`.
- oxlint forbids `instanceof` and `any`. Use Three.js's `isMesh`/`isLight`/`isCamera` flags. Where a disable comment is unavoidable, give it a reason.
- Naming follows `GLOSSARY.md`. No model names in commits, code or docs.
- Builder and reviewer agents run on Sonnet (user's request).

## Review Focus

1. **A scene that names an unknown script or param** (renamed in code after a save) → load throws `Unknown script "X" on node "Path/To/Node"` or `Unknown param "p" for script "X" on node "…"`. The editor shows a red banner with that message instead of a blank page. Tests in Task 1 and Task 5.
2. **Ball at 1.5 × MAX_SPEED at 30 fps** must not tunnel through paddles or shields with Rapier. The existing ported tests run in Task 2.
3. **Saving after Play or after build()** must not write runtime objects (sparks, glow lights, collider wireframes). Tests in Task 1 (`writeScene` skips runtime) and Task 5 (an edit round-trip adds no objects).
4. **Paddle grows or shrinks in play** (Pong power-up) → its collider matches the new size on the next `contacts` call. Test in Task 2.
5. **A material shared by two meshes**, edited in the inspector → both change, the inspector says "shared by 2 objects", and the saved JSON still holds one material. Test in Task 5.

---

### Task 1: Three.js JSON scenes and multiple scripts per node

The scene format moves to Three.js JSON, and nodes get several scripts. Shape, Light and Camera are removed, and Pong's scene is converted mechanically: the meshes, lights and camera those built-ins created become real objects in the file. Pong's own scripts still generate their meshes for now; Task 4 moves those into the scene.

**Files:**
- Replace: `packages/engine/src/scene.ts`, `scene.test.ts`, `build.ts`, `build.test.ts`
- Modify: `script.ts`, `world.ts`, `world.test.ts`, `game.ts`, `game.test.ts`, `builtins.ts` (Collider only), `index.ts`, `packages/games/src/pong/scene.json`, Pong scripts that read `scriptOf`/built-ins
- Delete: Shape, Light and Camera from `builtins.ts`

**Interfaces:**
- Produces (engine):
  - `type SceneJson = { object: Record<string, unknown> } & Record<string, unknown>`: the output of `Object3D.toJSON()`.
  - `interface ScriptEntry { type: string; params?: Record<string, ParamValue> }`, stored in `node.userData.scripts`.
  - `readScene(json: unknown): Object3D` parses with `new ObjectLoader().parse`. It runs no scripts. It throws `Not a Three.js scene` when `object` is missing.
  - `writeScene(root: Object3D): SceneJson` returns `root.toJSON()` without any object whose `userData.runtime` is true, or that object's subtree.
  - `formatScene(json: SceneJson): string` is `JSON.stringify(json, null, 2) + "\n"`.
  - `checkScripts(root: Object3D, registry: ScriptRegistry): void` throws the two messages from Review Focus 1. A node path is the names from the root's child down, joined by `/`.
  - `buildScene(json: unknown, registry: ScriptRegistry): Object3D` runs `readScene`, then `checkScripts`, then creates the script instances in list order and runs each `build()`. Every object that was not in the parsed tree gets `userData.runtime = true`.
  - `scriptsOn(node: Object3D): ReadonlyArray<Script>` replaces `scriptOf`. Instances are kept in a module `WeakMap`, never in `userData`.
  - `Script.get<T extends Script>(cls: abstract new () => T): T | undefined` finds a sibling on the same node.
  - `createWorld({ scene: unknown, … })` takes the raw JSON. Objects added during `ready()` and by `spawn` are marked runtime too.
  - `withBuiltins(registry)` adds only `Collider`.
- Unchanged: frame order, events, systems, `end`, `dispose`, `defineSceneGame`, `RenderContext`.

- [ ] **Step 1: Failing tests** in `scene.test.ts` / `build.test.ts`:
  - A `Group` with a `Mesh` child (box geometry, standard material) and a `PointLight` → `writeScene` → `readScene` gives the same types, names, uuids, positions and geometry parameters.
  - Two meshes sharing one material → the written JSON has one entry in `materials`, and after reading back both meshes reference the same material object.
  - `writeScene` skips a child with `userData.runtime = true`, and that child's geometry and material are left out too.
  - `buildScene` with `userData.scripts: [{type:"A"},{type:"B"}]` runs A's build before B's, and `b.get(A)` returns the A instance.
  - A mesh added by `build()` has `userData.runtime === true`. The parsed nodes don't.
  - An unknown script or unknown param throws the exact message with the node path, for example `Unknown script "Nope" on node "Arena/Left"`.
  - Params equal to their defaults are omitted. `resolveParams` behaviour is unchanged.
- [ ] **Step 2: Run** `npx vp test --filter @couch/engine` → new tests FAIL.
- [ ] **Step 3: Implement** the interfaces above. Port `world.ts`, `game.ts` and their tests to the new scene input and to `scriptsOn`. In `world.test.ts`, assert that a node `spawn`ed in play is runtime.
- [ ] **Step 4: Convert Pong's `scene.json`** with a throwaway script in the scratchpad, not committed. Build the old tree with the old engine at the commit before this task, but stop each `Shape`, `Light` and `Camera` node from running anything but its own build. Then write the result with `toJSON()`:
  - Built-in nodes become the plain `Mesh`/light/`PerspectiveCamera` they produced, with the same name and transform.
  - Every other node keeps its script as `userData.scripts: [{type, params}]`.
  - The light child offset from revision 1 must survive (the light sits at its node's position).
  - Pong scripts that found a camera or light through the built-in now find the Three.js object by name or type.
- [ ] **Step 5: Run** `npm run ready` → PASS. All 54 Pong tests pass with unchanged expected values.
- [ ] **Step 6: Screenshot parity**: rerun the revision 1 Pong screenshot script (`/tmp/claude-0/s/497439772196/scratchpad/pong-shots/`) at 1280×720 and 390×844. Compare with the saved "before" images: at most a handful of pixels may differ.
- [ ] **Step 7: Commit** `git commit -m "Engine: Three.js JSON scenes, several scripts per node"`

---

### Task 2: Rapier colliders and `world.contacts`

**Files:**
- Replace: `packages/engine/src/collider.ts`, `collider.test.ts`
- Modify: `world.ts` (async `createWorld`, `contacts`, `overlaps` removed), `game.ts` (Rapier init before the loop), engine tests that call `createWorld`, `index.ts`, `packages/games/src/pong/scene.json`, `systems/bounces.ts`, `systems/powerups.ts`, Pong scripts and tests touching `Hitbox`/`overlaps`

**Interfaces:**
- Consumes: Task 1's `buildScene`, `scriptsOn`, runtime marking.
- Produces:
  - `initPhysics(): Promise<void>` runs `RAPIER.init()` once. It is memoised and lives in `collider.ts`.
  - `createWorld(opts): Promise<World>` awaits `initPhysics()`.
  - `Collider` params:
    - `shape`: choice `cuboid|ball|capsule|cylinder|cone|convexHull|trimesh`, default `cuboid`
    - `hx`, `hy`, `hz`: default `0.5`
    - `radius`: default `0.5`
    - `halfHeight`: default `0.5`
    - `group`: default `"default"`
    - `ox`, `oy`, `oz`: default `0`
    - `convexHull` and `trimesh` take the node's own `BufferGeometry` (positions, and the index for trimesh).
  - `Collider.owner<T extends Script>(cls): T | undefined` looks on its node, then on the nearest ancestor.
  - `interface Contact { a: Collider; b: Collider; normal: Vector3; depth: number }`. `world.contacts(groupA: string, groupB: string): Array<Contact>`:
    - `a` comes from `groupA`, and `normal` is a unit vector from `b` to `a`.
    - `depth` is ≥ 0, and touching counts.
    - When the two groups are the same, each pair is listed once.
    - Positions are read from `matrixWorld` at call time: call `root.updateMatrixWorld()` first.
  - The collider applies its node's world scale to its sizes: cuboid per axis, ball by the largest absolute scale, hull and trimesh by scaled vertices. The Rapier shape is rebuilt whenever params or world scale differ from the last build.
  - `build()` adds a wireframe of the real shape as a runtime child. `ready()` hides it.
- Approach: no Rapier `World` and no bodies. Each pair goes through `RAPIER.Shape.contactShape(pos1, rot1, shape2, pos2, rot2, 0)` (check the exact signature in the rapier.js docs). If the reported distance is ≤ 0 it is a contact: depth is `-distance`, and the normal is derived from `normal1`. The test pins the sign.
- `game.ts`: `create()` still returns at once. The loop starts after `initPhysics()` resolves, and input before then is ignored. If `stop()` is called before that, the loop never starts.

- [ ] **Step 1: Install Rapier** per Global Constraints. Confirm that `await RAPIER.init()` works under `vp test` in Node with no extra configuration. If it doesn't, stop and report.
- [ ] **Step 2: Failing tests** (`collider.test.ts`):
  - Two unit cuboids with centres 0.9 apart on x → one contact, `depth ≈ 0.1`. The normal is `(-1,0,0)` when `a` is the left one.
  - Centres 1.0 apart → a contact with `depth ≈ 0` (touching counts). Centres 1.1 apart → none.
  - A ball against a cuboid, and a capsule against a cuboid, each give a contact.
  - Querying the same group with three overlapping balls gives three pairs, not six.
  - Moving a node after the first query changes the next result with no other call.
  - Changing `hy` at runtime (paddle grows), or setting the node's scale to 2, changes the next result.
  - `owner(Cls)` finds a script on an ancestor.
  - The wireframe child is runtime and hidden after `ready()`.
  - `create()` → `stop()` before init resolves: no frame runs and no error is thrown.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** → PASS.
- [ ] **Step 6: Port Pong**:
  - Remove the `Hitbox` child nodes. Put `Collider` entries on the paddle, ball, bonus-ball and shield nodes (`cuboid`, with a small `hy` matching the mesh thickness) and on the power-up (`ball`), each with the old size and group.
  - `bounces.ts` and `powerups.ts` call `world.contacts` to find candidate pairs. The existing geometric checks still decide every bounce and pickup (spec call 1).
  - Pong tests await `createWorld`.
  - Run `npm run ready` → PASS with unchanged expected values. Also run `npx vp build --filter @couch/gamepad` and check that `grep -l rapier apps/gamepad/dist/assets/*` finds nothing.
- [ ] **Step 7: Screenshot parity** as in Task 1.
- [ ] **Step 8: Commit** `git commit -m "Engine: Rapier colliders for any shape, world.contacts"`

---

### Task 3: Input system

**Files:**
- Create: `packages/engine/src/input.ts`, `input.test.ts`
- Modify: `world.ts` (`setInput` through the layout, `input(id)` returns `Input`, `pressed` cleared at the end of each frame), `game.ts`, `contract.ts` if needed, `index.ts`, `packages/games/src/pong/systems/paddles.ts`

**Interfaces:**
- Produces:
  - `interface Input { axis(name: string): number; held(name: string): boolean; pressed(name: string): boolean }`. An unknown name returns `0` or `false`.
  - `interface Layout { axes: ReadonlyArray<string>; buttons: ReadonlyArray<string>; feed(state: InputState, data: unknown): void; keys: ReadonlyArray<KeyMap> }`, exported as `LAYOUTS: Record<ControllerLayout, Layout>`:
    - `tilt`: axis `tilt`. Feed `{tilt}`.
    - `dpad`: buttons `up down left right a b`. Feed `{dpad}` / `{button}`: a press that is held for one frame.
    - `kart`: axis `steer` (fed from `{tilt}`), buttons `gas brake item` (fed from `{button, down}`).
  - `KeyMap = Record<string, { axis: string; dir: -1 | 1 } | { button: string }>`, one per player index:
    - `tilt`: P1 `w`/`s` (−1/+1), P2 `ArrowUp`/`ArrowDown`.
    - `dpad`: P1 arrows, `Enter` → `a`, `Escape` → `b`.
    - `kart`: no keys yet (empty array).
  - `createKeyboard(layout: ControllerLayout, playerIds: ReadonlyArray<string>): { keydown(key: string): void; keyup(key: string): void; tick(dt: number): Array<{ playerId: string; data: unknown }> }`. While a key is held its axis moves toward its direction at 4 per second, and toward 0 at the same rate once released. `tick` returns the same device messages a phone would send, so keyboard input goes through `feed` like everything else.
  - `WorldOptions.layout: ControllerLayout` is required. `defineSceneGame` passes the game's `controller`.

- [ ] **Step 1: Failing tests**:
  - Feeding tilt `{tilt: 0.5}` gives `axis("tilt") === 0.5`.
  - A dpad `{button:"a"}` gives `pressed("a")` for the frame it arrives in, then false.
  - A kart `{button:"gas", down:true}` gives `held("gas")` until `down:false`.
  - Unknown names give 0/false.
  - Keyboard: holding `w` for 0.1 s gives P1 tilt −0.4, and for 1 s gives −1 (clamped). Releasing goes back toward 0. Keys for a player beyond `playerIds.length` are ignored.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Port Pong**: `paddles.ts` reads `world.input(id).axis("tilt")`. The `isTilt` guard goes. Pong tests keep feeding `world.setInput(id, {tilt})`. Run `npm run ready` → PASS.
- [ ] **Step 6: Commit** `git commit -m "Engine: input system with layouts and keyboard maps"`

---

### Task 4: Pong's placed objects move into the scene

**Files:**
- Modify: `packages/games/src/pong/scene.json`, `scripts/Arena.ts`, `Paddle.ts`, `Ball.ts`, `Shield.ts`, `PowerUp.ts`, `look.ts` if colours move

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: the scene file contains the objects listed in spec call 3, with base colours:
  - arena floor, walls, centre line and circle, goal lines
  - paddle, ball, bonus-ball, shield and power-up puck meshes
  - the key and ambient lights
  
  Scripts find their meshes by name on their own node (`this.node.getObjectByName(…)` or `this.node` itself) instead of creating them. Effects stay script-made: glow lights, sparks, trails, flashes, the power-up symbol, the HUD, the camera fit and shake, bloom. Glow multipliers and player colours are applied in `ready()` (spec call 3). A script that needs its own copy of a shared material clones it at runtime.

- [ ] **Step 1: Write the new `scene.json`** with a throwaway scratchpad script that runs the current `build()`s and writes the result with `writeScene`, with the meshes above *not* marked runtime. Then remove the creating code from those scripts.
- [ ] **Step 2: Add a test** (`game.test.ts`): `writeScene(buildScene(pongScene, registry))` deep-equals the parsed `scene.json`, so build adds nothing that would be saved.
- [ ] **Step 3: Run** `npm run ready` → PASS, all Pong tests unchanged.
- [ ] **Step 4: Screenshot parity** as in Task 1, plus one mid-rally frame with a power-up visible. Send the before/after pair to the user.
- [ ] **Step 5: Commit** `git commit -m "Pong: placed objects live in the scene"`

---

### Task 5: Editor document on Three.js JSON, generic inspector

This task reuses the work in progress from `5b08a38` where it fits. Fix its `vp check` formatting first. Then fix the `vue-tsc` error: replace the parameter properties at `viewport.ts:101-102` with explicit fields.

**Files:**
- Modify: `apps/editor/src/doc.ts`, `doc.test.ts`, `draft.ts`, `draft.test.ts`, `viewport.ts`, `viewport.test.ts`, `App.vue`, `components/*`, `savePlugin.ts`
- Create: `apps/editor/src/descriptors.ts`, `descriptors.test.ts`, `components/AddMenu.vue`, `components/ScriptsPanel.vue`

**Interfaces:**
- Consumes: `readScene`, `writeScene`, `formatScene`, `checkScripts`, `buildScene`, `scriptsOn`, `ScriptEntry`, `withBuiltins` from the engine, and `sceneGames` from `@couch/games`.
- Produces:
  - `type NodePath = Array<number>` (child indexes from the root) stays.
  - `edit(doc: SceneJson, fn: (root: Object3D) => void): SceneJson` runs `readScene`, then `fn`, then `writeScene`. UUIDs stay the same because `toJSON` keeps them. Every document operation is written on top of it, including the existing `addNode`, `removeNode`, `duplicateNode`, `moveNode` and `updateNode`. `addNode` now takes an `Object3D`. `duplicateNode` gives the copy new uuids for the object, and keeps the geometry and material shared.
  - `History` and drafts store `SceneJson`. The limit stays 100.
  - `descriptors.ts`: `type Field = { key: string; label: string; kind: "number"|"color"|"boolean"|"text"|"vec3"|"degrees"|"choice"; options?: Array<string> }`. `fieldsFor(obj: Object3D): Array<{ group: "Object"|"Geometry"|"Material"|"Light"|"Camera"; target: "object"|"geometry"|"material"; fields: Array<Field> }>`, using the families and properties listed in spec "Inspector".
    - Geometry fields come from `geometry.parameters`. A change rebuilds the geometry from its type with the new parameters and keeps its uuid.
    - Material changes edit the shared material in place.
    - `sharedCount(root: Object3D, material: Material): number`.
  - `ADD_ITEMS: Array<{ label: string; make(): Object3D }>`:
    - Group
    - Mesh with Box, Sphere, Cylinder, Cone, Capsule, Torus, Plane, Circle and Ring geometry, each with a `MeshStandardMaterial`
    - Ambient, Hemisphere, Directional, Point and Spot light
    - Perspective camera
  - `ScriptsPanel`: the node's `userData.scripts`, in order. It can add an entry from the game's scripts plus `Collider`, remove one, move one up or down, and edit params, with inputs from `Script.params` defaults. Only non-default values are stored.
  - Viewport: `buildScene(doc)` after each committed edit. Clicking a runtime object selects its nearest non-runtime ancestor. While dragging a handle, the object moves directly, and the change is committed on release.
  - `savePlugin.ts` (revision 1 deferred minors):
    - reject a request whose `Origin` doesn't match the dev server's host;
    - reject a `Content-Type` that isn't JSON;
    - resolve the games folder from the plugin's own location (`import.meta.dirname`), not from `config.root`.
  - A load error (for example from `checkScripts`) shows a red banner with the message.

- [ ] **Step 1: Failing tests**:
  - doc: `edit` that renames a node changes only that name and keeps every uuid.
  - doc: `addNode(Mesh)` adds the object plus one geometry and one material entry.
  - doc: removing the last user of a geometry drops it from `geometries`.
  - doc: `duplicateNode` keeps the material shared (Review Focus 5).
  - descriptors: a `Mesh` with `BoxGeometry` gets the Object, Geometry (`width height depth …`) and Material groups. A `SpotLight` gets the Light group with `angle` and `penumbra`. A `PerspectiveCamera` gets `fov near far`.
  - descriptors: changing box `width` keeps the geometry's uuid.
  - descriptors: `sharedCount` is 2 for a material shared by two meshes.
  - savePlugin: a wrong `Origin` → 403; a non-JSON content type → 415.
  - viewport: a runtime child resolves to its owner's `NodePath`.
- [ ] **Step 2: Run** `npx vp test --filter @couch/editor` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Verify in a browser** (Playwright, 1280×800, scratchpad):
  - Open `localhost:5175` and pick Pong.
  - Add a Torus, change its colour and its radius, add a `Collider` (ball) to it, and check that its wireframe shows.
  - Ctrl+S → `git diff packages/games/src/pong/scene.json` shows only the torus, its geometry, material and script entry.
  - Ctrl+Z works. A reload keeps the draft.
  - Revert the scene file afterwards.
  - Send a screenshot to the user.
  - Run `npm run ready` → PASS.
- [ ] **Step 6: Commit** `git commit -m "Editor: Three.js JSON document, add menu, generic inspector, scripts"`

---

### Task 6: Editor Play mode

**Files:**
- Modify: `App.vue`, `components/Viewport.vue`, `components/TopBar.vue`

**Interfaces:**
- Consumes:
  - `SceneGame.play(ctx, scene)`, which now takes `SceneJson`.
  - `createKeyboard` and the game's `controller` from Task 3.
  - `PLAYER_COLORS` from `@couch/games`.
- Players: ids `p1..p4`, names `Player 1..4`, `color: PLAYER_COLORS[index]`. There are 2 players unless the layout's `keys` has fewer.
- Play:
  - Hide the edit viewport and run `game.play({container, players, end}, history.current)`.
  - On each animation frame, forward `tick(dt)` to `instance.input`. Keyboard listeners sit on `window`.
  - Editing is disabled while playing.
- Stop (the button, or when `end` fires, with the scores in a toast): call `instance.stop()` and show the edit viewport again. The document is unchanged.
- A layout with no keys (kart) disables Play, and its tooltip says "No keyboard controls for this layout yet".

- [ ] **Step 1: Implement and wire.**
- [ ] **Step 2: Verify in a browser**:
  - Play Pong with 2 players and hold `w` and `ArrowDown`: the paddles move and a point scores.
  - Stop: the scene in the editor is unchanged, `git status` is clean, and no runtime object went into the document.
  - Edit a script's code while the dev server runs: the page reloads and Play shows the change.
  - Run `npm run ready` → PASS.
- [ ] **Step 3: Commit** `git commit -m "Editor Play mode with keyboard players"`

---

### Task 7: Docs and final check

**Files:**
- Modify: `packages/engine/README.md`, `ARCHITECTURE.md`, `GLOSSARY.md`, `FEATURES.md`

- [ ] **Step 1: Engine README**: rewrite it for revision 2. Cover:
  - scenes as Three.js JSON (place objects in the editor, generate effects in scripts);
  - scripts and `get`;
  - runtime objects;
  - `Collider` params and `world.contacts` with the normal convention;
  - `world.input(id)` with the layout tables and keyboard keys;
  - frame order;
  - shared materials and cloning at runtime;
  - the Pong example, updated.
  
  Every code snippet must compile. Check this with a scratch `.ts` file under `vp check`, then delete the file.
- [ ] **Step 2: `ARCHITECTURE.md` / `GLOSSARY.md`**:
  - Games are scenes of Three.js objects with scripts.
  - Rapier is used for detection only.
  - Input is read through layouts.
  - Glossary rows: Node, Script, Runtime object, System, Scene, World, Event, Collider, Contact, Input, Layout, Editor, Play mode.
- [ ] **Step 3: `FEATURES.md`**: developer stories:
  - "As a developer I want to add any Three.js mesh, light or camera to a scene and edit its properties…"
  - "…attach several scripts to a node…"
  - "…give any node a collider of any shape and ask what touches what, in which direction…"
  - "…read player input by action name, whatever the device…"
  - "…save with Ctrl+S, undo, keep drafts…"
  - "…press Play and try the scene with the keyboard…"
- [ ] **Step 4: Final verification**:
  - `npm run ready` → PASS.
  - `npm run build:pages` → PASS, and `apps/launcher/dist` has no editor files.
  - The gamepad bundle has no Rapier.
  - `npm run dev` starts launcher, gamepad and editor.
- [ ] **Step 5: Commit** `git commit -m "Docs: generic scene engine"`
