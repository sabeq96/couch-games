# Scene engine and editor — design

## Intent

Make game code organised and readable, and let the developer lay out levels by hand.

Today each game is a rules class plus a hand-built Three.js renderer, wired up in an `index.ts` that repeats the same loop, resize and teardown plumbing (`pong/index.ts`, `kart/index.ts`). Big files hold many unrelated things (`kart/world.ts`, 932 lines; `kart/race.ts`, one `Race` class for laps, bumps, items, traps and rockets).

The new shape:

- A game is a **scene**: a tree of **nodes**, saved as a JSON file in the repo.
- A node can have a **script** attached: a TypeScript class with standard hooks, which owns that one thing's look and behaviour (a paddle, a ball, a mystery box).
- Rules that span many nodes (a ball scoring, karts bumping) are **systems**: plain functions in the game's folder, one rule per file.
- A **dead simple, dev-only editor** shows the scene, lets the developer add, move and tune nodes, save, and press Play to try it with the keyboard.

The user's words: "dead simple editor, dev friendly, where I'll be able to preview my level design live", and "code organization where I'll be able to do nodes and scripts attached", plus "something" for logic that isn't one object's (systems).

## Scope of this design

1. The engine runtime and the editor, in a new workspace.
2. Pong moved onto it, as the proof.

Kart moves in a **second, separate design** after this one ships. Kart keeps running on the current contract until then; nothing in this design may break it.

## Goals

- Nodes, scripts and systems as the way games are written.
- Scene files the editor saves and games load; edits in the editor never touch `.ts` files.
- The engine owns the game loop, renderer, resize, input routing and teardown; a game supplies only its scene, scripts and systems.
- Built-in overlap detection (colliders) shared by games; responses stay in each game.
- Engine docs that explain how to build a game the engine's way.
- Editor: see the scene in 3D, add / select / move / rotate / scale / rename / delete / duplicate nodes, attach a script, edit its parameters, undo/redo, save, Play/Stop with keyboard players.
- Pong plays and looks exactly as it does today, on phones, through the launcher.
- Each game's folder reads as: a scene file, a `scripts/` folder, a `systems/` folder, a short `index.ts`.

## Non-goals

- Moving the kart race (next design).
- Editing a scene while it plays (agreed: Play, then Stop, then edit).
- Keyframe animation, timelines, a material editor, model or texture import, terrain or curve/road editing.
- Running the editor anywhere but the local dev server; deploying it.
- An entity-component library (miniplex, bitECS) or a physics engine.
- Players ever seeing or using the editor.

## Anti-goals

- **The editor grows into a general 3D tool.** If a feature isn't needed to place and tune nodes of our own games, it's out.
- **Scripts that have to defend against the editor.** Scripts run only in play mode, on a freshly built scene; they never see a node moved or replaced mid-game.
- **Game code that depends on the editor**, or an editor that ends up in the deployed bundle.
- **Pong getting worse**: different feel, lost effects, lower frame rate, or lost test coverage.
- **New vocabulary beyond node, script, system, scene** (plus world, event and collider, which the docs explain).
- **Complexity.** The user's standing instruction: keep it simple. Prefer the smallest mechanism that covers Pong and kart; no generality for games we don't have.

## Approaches

- **A — Our own small runtime and editor on Three.js (chosen by the user).** Three.js's `Object3D` tree is the node tree; scripts and systems are a thin layer; the editor is a small Vue app using Three.js's own `TransformControls` and `OrbitControls`. All our code, in our style, scripts are normal TypeScript files.
- **B — Fork the official three.js editor.** Has outliner, inspector, handles, undo and Play already, but it's a large plain-JS app not published on npm, with its own UI library, and its scripts are code strings stored inside the scene file. Rejected: adapting it is more work than building the small part we need, and it can't be upgraded cleanly.
- **C — LittleJS with its built-in editor.** Rejected: full rewrite of both games, its 3D renderer has one camera per frame (kart split screen unproven), no nodes-with-scripts-in-files model, editor edits 2D tile maps and its own 3D level format.

## Decisions taken in the conversation

- Approach A.
- No miniplex; no physics library.
- Scripts are attached to nodes; systems handle rules across nodes.
- Live preview means **Play inside the editor**, plus Vite reloading the editor when a script file changes. No edit-while-playing.
- Spinning boxes and similar script-driven motion are the "animations" wanted; they run in Play mode. No keyframe timeline.
- Editor changes only write the scene JSON; code is never generated or edited by the editor.
- The editor runs on the dev server only and is not deployed. Saving goes through a small Vite dev-server plugin; no new npm package for it.
- The engine is its own workspace.
- Pong first; kart later as its own design.

## Packages

```
packages/engine   @couch/engine   runtime: nodes, scripts, systems, scene files, game shell (shipped with games)
apps/editor       @couch/editor   dev-only editor app (never built for deploy)
packages/games    @couch/games    games, now written as scenes + scripts + systems
```

Dependency rule (updates `ARCHITECTURE.md`):

- `engine` imports nothing from the repo. It depends on `three`.
- `games` depends on `engine`.
- `editor` depends on `engine` and `games` (to list games, their scenes and scripts).
- `launcher` keeps depending on `games` only, through the unchanged `GameDefinition` contract.

**Builder's note, my call:** the user asked for "a separate engine workspace". The editor lives in its own `apps/editor` rather than inside `packages/engine`, because it has to import the games' scripts, and the engine must not import games. The engine workspace still holds everything the editor and games share.

## Runtime (`@couch/engine`)

### Node

A node is a Three.js `Object3D`. Its name, position, rotation (Euler, degrees in the file), scale and children come from the scene file. No wrapper class.

### Script

```ts
export class MysteryBox extends Script<{ respawn: number; spin: number }> {
  static params = { respawn: 3, spin: 1 };   // defaults; the inspector shows these as fields
  build() { /* make meshes from this.params; runs in the editor and the game */ }
  ready() { /* play only: once, after every node in the scene is built */ }
  update(dt: number) { this.node.rotation.y += this.params.spin * dt; }  // play only, once per frame, after systems
  destroy() { /* play only: free what ready() made */ }
}
```

- `build()` makes the node's visuals from its parameters. It runs in the editor too, so a node looks right while you place it. It gets no world: it must not start timers, read input or read players. When a parameter changes in the editor, the node is rebuilt.
- Anything that depends on players (a paddle in its player's colour, names) is applied in `ready()`. While editing, such nodes show neutral (`NO_COLOR`); in the editor's Play the fake players get palette colours like real ones. *(My call: keeps `build()` free of the world, so the editor never needs a stand-in.)*
- `ready()`, `update(dt)`, `destroy()` run in play mode only (in the game and in the editor's Play).
- `this.node` is the node; `this.params` are the defaults merged with the scene's values; `this.world` is the running world (below).
- Parameter types are inferred from the default: number, string, boolean, colour (string starting `#`), or a choice from a list (declared as `{ choice: ["left", "right"], value: "left" }`). That set is all the inspector supports.
- A game registers its scripts by name in one map; the name stored in the scene is that key.

Built-in scripts the engine ships, so a level can hold plain objects with no game code:

- `Shape`: box, sphere, cylinder or plane, with size and colour params.
- `Light`: ambient, directional or point, with colour and intensity.
- `Camera`: the camera the game renders from (perspective, fov param).
- `Collider`: see below.

A node with no script is a plain group.

### System

```ts
export const scoring: System = (world, dt) => {
  for (const ball of world.all(Ball)) { /* … */ }
};
```

- A plain function, run every frame after every script's `update`, in the order the game lists them.
- `world.all(ScriptClass)` returns the script instances of that class; `world.first(ScriptClass)` the one, or throws.

### Colliders

Overlap detection is built in; what happens on contact is always the game's.

- A `Collider` is a built-in script on its own child node (a node has one script, so a paddle's hitbox is a child "Hitbox" of the paddle node).
- Params: `shape` (`box` or `circle`), `width`/`depth` for a box, `radius` for a circle, `group` (a name such as `"paddle"`, `"ball"`, `"kart"`).
- Flat: shapes live on the ground plane (x/z) at the node's world position and scale; boxes are axis-aligned and ignore rotation. That covers Pong (boxes) and karts (circles).
- The editor draws colliders as wireframes, so hitboxes are seen and sized like any node. In the game they are invisible.
- `world.overlaps("ball", "paddle")` returns `{ a, b, normal, depth }` for every overlapping pair, where `a` is from the first group, `normal` points from `b` to `a`, and `depth` is how far to push `a` out. `a.owner(Ball)` gives the nearest ancestor's script of that class.
- Checked on demand, per substep, by brute force. Fine at our object counts; no spatial index until a game needs one.
- No physics: no forces, no automatic pushing apart. Systems apply their own rules (Pong's bounce angle, kart bumps).

### World

What a running scene gives scripts and systems:

- `all` / `first` queries.
- `players`: the `Player` list the launcher passed in.
- `input(playerId)`: that player's latest input data (tilt, D-pad, buttons as plain data); scripts and systems read it, nothing is pushed.
- `emit(event)` / `events()`: plain events, read by scripts that make effects (sparks, shake, HUD banners).
- **Frame order:** each frame, systems run (in substeps, see `maxStep`), then every script's `update(dt)` runs once with the whole frame's `dt`. Scripts' `update` sees the events systems emitted this frame; then they are dropped. An event a script emits is seen by scripts in the next frame. So effects fire in the same frame as their cause, once each, and visuals always show the latest positions. *(Revised while planning: simpler than "scripts first, events next frame", and it removes the one-frame lag.)*
- `overlaps(groupA, groupB)`: collider pairs that overlap right now (see Colliders).
- `random()`: the game's random source, injectable for tests.
- `end(result)`: report the result to the launcher (with the game's own delay, as today).
- `container`: the HTML element, for DOM overlays like the HUD.
- `spawn(scriptName, params, parent?)` / `remove(node)`: add or remove nodes during play (power-ups, bonus balls).

### Game shell

`defineSceneGame({ id, name, minPlayers, maxPlayers, controller, scene, scripts, systems, maxDt, maxStep?, render? })` returns the existing `GameDefinition`, so the launcher is unchanged. The shell owns what every game repeats today: canvas and `WebGLRenderer`, resize, the frame loop with a capped `dt`, input routing, teardown on `stop()`. `maxStep` splits a frame into equal substeps of at most that length, running all systems once per substep (scripts' `update` still runs once per frame) (Pong needs 1/120 s today so a fast ball can't skip a paddle). `render` is an optional hook for a game that draws differently (Pong's bloom composer; kart's split screen later).

### Running without a screen

The world must build and step a scene with no canvas and no WebGL (Node test runner): scripts' `build()` may create meshes and materials, which Three.js allows without a renderer. Tests drive games this way.

### Engine docs

`packages/engine/README.md` is the guide to working the engine's way, written alongside the engine and kept current:

- Concepts: node, script, system, scene, world, events, colliders, game shell.
- How-tos: add a game, add a script with params, add a system, react to an overlap, emit and read events, spawn and remove nodes, test a game headlessly, use the editor.
- The rules: visuals in `build()`, behaviour in `ready`/`update`; rules across nodes in systems; never look nodes up by name (use script queries and params); effects listen to events; the scene stores only what differs from defaults; detection by colliders, response in systems.
- Pong as the worked example.

### Scene file

```json
{
  "version": 1,
  "nodes": [
    {
      "name": "Left paddle",
      "script": "Paddle",
      "params": { "side": "left" },
      "position": [-3.76, 0, 0],
      "rotation": [0, 0, 0],
      "scale": [1, 1, 1],
      "children": []
    }
  ]
}
```

- Only parameters that differ from the script's defaults are stored.
- Loading fails with a clear error naming the node if a script name is unknown or a parameter isn't declared by the script. Each game has a test that loads its scene, so a renamed script fails the tests, not a live game.
- Files are formatted with 2-space indent and stable key order, so git diffs stay readable.
- Games import the file directly (`import scene from "./scene.json"`); Vite bundles it.

## Editor (`apps/editor`)

Started by the root `npm run dev` alongside the launcher and gamepad, on its own port. Not included in `build:pages`; the deploy is unchanged.

```
┌───────────────────────────────────────────────────────────────────────┐
│ [Pong ▾]   ↶ ↷   Save   ▶ Play (2 players ▾)              ● unsaved   │
├──────────────┬────────────────────────────────────────┬───────────────┤
│ Scene        │                                        │ Inspector     │
│ ▾ Arena      │                                        │ Name [Ball  ] │
│   Left wall  │            3D view                     │ Pos  x y z    │
│   Right wall │       (orbit; handles on selection)    │ Rot  x y z    │
│ ▸ Left paddle│                                        │ Scale x y z   │
│ ▸ Right pad. │                                        │ Script [Ball▾]│
│   Ball       │                                        │ ── params ──  │
│ + Add node ▾ │                                        │ trail  [ 18 ] │
└──────────────┴────────────────────────────────────────┴───────────────┘
```

- **Game picker**: lists games from `@couch/games` that have a scene.
- **3D view**: renders the scene through each script's `build()`. Orbit with the mouse; click selects; `TransformControls` handles; W / E / R switch move / rotate / scale.
- **Scene tree**: select, rename (double-click), drag to reparent, Delete, Ctrl+D duplicate.
- **Add node**: a list of the game's scripts plus the built-in ones and "Empty"; adds under the selection.
- **Inspector**: name, transform, script, the script's parameters as fields.
- **Undo/redo**: Ctrl+Z / Ctrl+Shift+Z, by snapshots of the scene data.
- **Save**: Ctrl+S or the button. The browser sends `{ game, scene }` to a dev-server endpoint added by a small Vite plugin in the editor's config, which writes `packages/games/src/<game>/scene.json`. The plugin only writes paths of that exact form.
- **Unsaved edits survive reloads**: kept in `localStorage` per game until saved, so a Vite reload after a script change loses nothing. The top bar shows unsaved state.
- **Play / Stop**: Play builds a fresh world from the current (unsaved included) scene, with the chosen number of fake players, through the same game shell the launcher uses. Stop throws that world away; the edited scene is untouched.
- **Keyboard players in Play**: per controller layout. Tilt: player 1 W/S, player 2 ↑/↓, ramping tilt toward ±1 while held and back to 0 on release. D-pad: arrows, Enter, Escape for player 1. Kart is out of scope here.

## Pong on the engine

Target layout:

```
pong/
  index.ts        defineSceneGame(...) — a dozen lines
  scene.json      arena, walls, two paddles, ball, camera, lights
  scripts/        Arena, Wall, Paddle, Ball, PowerUp, Shield, Sparks, Trail, Hud, …
  systems/        serve, paddles, ballMotion, bounces, powerups, scoring, …
```

- **`PongMatch` is dissolved**, not wrapped: its state moves onto scripts and its `step()` becomes systems, because organised, readable code is the point of this work. *(My call, from the conversation's goal.)* To keep the feel identical, the systems run in the same order as today's `step()` (paddles, serve, ball motion, bounces, bonus ball, power-ups, scoring), with the same 1/120 s substep.
- The exact script and system names are a direction, not a contract: one thing per script, one rule per system, named in the game's own words (GLOSSARY.md).
- **Camera**: Pong gets its own camera script that fits the court to the window on resize, as `render.ts` does today (fov, elevation and margins as params), instead of the built-in `Camera`. The editor's 3D view always uses its own orbit camera; Pong's camera is used in Play and in the game. *(My call: a hand-placed camera would break framing across phone and TV aspect ratios.)*
- `rules.ts`'s pure helpers (`ballSpeed`, `tiltToPaddleY`, the power-up maths) stay as plain functions that scripts and systems call.
- Bloom stays, through the game shell's `render` hook.
- The HUD stays a DOM overlay, owned by a script.
- `rules.test.ts` covers today's behaviour. Every behaviour it tests stays tested, ported to drive the world headlessly: load the scene, feed input, step. Tests may set up an exact state directly on script instances after the world is ready (for example a ball's position and velocity), as today's tests do on `PongMatch`. *(My call.)* No behaviour is dropped to make tests pass.
- Done means: the ported tests pass; before/after screenshots of Pong at a fixed seed, at a TV and a phone-ish aspect ratio, match by eye *(my call, as an objective check the builder can run)*; the user confirms on real phones through the launcher that it plays and looks the same; and the scene opens in the editor with every object in `scene.json` visible and selectable (things spawned in play, like sparks or power-ups, are not in the scene and don't need to be).

## Docs to update

- `ARCHITECTURE.md`: packages, dependency rule, "Games are pure" replaced by the node/script/system model, the editor as dev-only.
- `GLOSSARY.md`: Node, Script, System, Scene, World, Editor, Play mode.
- `FEATURES.md`: developer stories for the editor (open a game's scene, place and tune nodes, save to the repo, play with the keyboard).

## Constraints

- Packages are added with the npm CLI, after reading each library's official getting-started page (CLAUDE.md). `three/addons` already has `OrbitControls` and `TransformControls`, so no new 3D package is expected.
- The repo uses vite-plus (`vp`). The first step of the work is to confirm its dev server supports a plugin's `configureServer` hook; if not, Save falls back to downloading the JSON file.
- `vp check`, all tests and the app builds must pass (`npm run ready`). The editor's `build` script only type-checks (`vue-tsc -b`), so `ready` covers it, and it produces no bundle. *(My call.)*
- Three.js version stays as in `packages/games`; the engine and editor use the same one.

## Left to the builder

- Exact names and split of Pong's scripts and systems.
- Whether Pong's nodes use world units directly or keep the 800×450 field units with a scale, as long as feel and look are unchanged.
- Editor styling (follow the launcher's Tailwind + daisyUI).
- How the world queries are indexed.
- Where in the frame events are cleared, as long as every effect still fires once per event.
