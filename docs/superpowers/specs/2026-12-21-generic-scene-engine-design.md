# Generic scene engine — design (revision 2)

Supersedes the runtime parts of `2026-12-21-scene-engine-editor-design.md` (revision 1). Where this document is silent, revision 1 still applies (packages, editor shell, dev-only deploy rule, Pong parity, docs to update).

## Intent

Revision 1 built an engine shaped around our two games: a custom scene format, three hand-picked built-ins (Shape, Light, Camera) with a few parameters, one script per node, flat box/circle colliders, and raw controller data handed to games. The user's feedback: the engine should handle **any scene**, harness **Three.js's own classes** instead of wrapping a few of them, use a **real collision library** for any shape, and treat controllers as a **generic input system**. Physics simulation is not wanted: games keep their own arcade movement rules; the engine answers "what touches what, in which direction, how deep".

## Goals

- A scene is any Three.js object tree: any mesh with any built-in geometry and material, any light, any camera, groups. Saved and loaded with Three.js's own JSON format.
- A node carries a list of scripts (components), not one.
- Collision detection for any shape through Rapier, used for detection only: contact pairs with normal and depth.
- A generic input system: games read named actions per player, never device messages.
- The editor edits Three.js objects generically: add any supported object, edit its own properties, attach scripts.
- Pong keeps playing and looking exactly as today.

## Non-goals

- Physics simulation: gravity, forces, rigid-body dynamics, joints, character controllers.
- Importing models or textures (glTF etc.). Noted as a likely next step; the format allows it later.
- Shape casts / ray casts. Rapier offers them; we add them when a game needs them (kart, likely).
- Moving kart onto the engine (still a later design).
- Changing the phone gamepad app or the network protocol.

## Anti-goals

- A wrapper per Three.js class. If Three.js has it, the engine uses it as is.
- Games that know which device a player uses.
- Pong feeling or looking different.
- Losing the engine work that already fits (frame loop, script lifecycle, events, systems, game shell, editor document/undo/drafts/save).

## Approaches considered

Collision (chosen by the user: **A**):

- **A — Rapier, detection only.** Our code moves objects; Rapier tracks colliders of any shape (cuboid, ball, capsule, cylinder, cone, convex hull or trimesh from a node's geometry) and reports contacts with normal and depth. Deterministic. Cost: ~1–2 MB WebAssembly.
- **B — Three.js math classes** (`Box3`, `Sphere`, `OBB`, `Capsule`, `Octree`). No dependency, but only some shape pairs, and we'd write the pairing and bookkeeping.
- **C — detect-collisions (2D).** Exactly the wanted API shape, but flat only, which contradicts "any scene".
- Full Rapier physics was rejected by the user: games keep arcade rules.

Scene format (my call, stated in the conversation without objection): **Three.js JSON** (`Object3D.toJSON()` / `ObjectLoader`) over keeping our own format, because it covers every object type Three.js has with no code of ours. Cost: verbose files and objects keyed by UUIDs; UUIDs are kept stable across saves so git diffs show only real changes.

## The model

### Node

A Three.js `Object3D` of any kind (`Group`, `Mesh`, `PointLight`, `PerspectiveCamera`, …). Its own properties (transform, geometry and its parameters, material and its properties, light colour and intensity, camera fov, shadows, visibility) are the scene's data. The engine adds nothing to them.

### Scripts (components)

- A node's scripts are listed in `userData.scripts`: `[{ "type": "Ball", "params": { … } }, { "type": "Collider", "params": { … } }]`. Order is the order they run.
- The `Script` class keeps revision 1's lifecycle (`build`, `ready`, `update(dt)`, `destroy`), `params` with declared defaults, and `this.node` / `this.world`.
- `world.all(Ball)` / `world.first(Ball)` find scripts across all nodes; `script.get(OtherScript)` finds a sibling script on the same node.
- Only parameters that differ from defaults are stored.
- **Runtime objects:** anything a script adds to the tree in `build()` or `ready()` (procedural effects, glow lights, HUD helpers) is marked runtime by the engine and never saved by the editor. What the user places in the editor is scene data; what scripts generate is not.

### Built-ins

- No Shape, Light or Camera scripts: those are plain Three.js objects now.
- One built-in script: `Collider` (below).
- Built-in script names are reserved.

### Collider (Rapier, detection only)

- Params: `shape` — `cuboid | ball | capsule | cylinder | cone | convexHull | trimesh`; size params per shape (`halfExtents` x/y/z, `radius`, `halfHeight`); `convexHull`/`trimesh` take the node's own mesh geometry; `group` (a name); `offset` (position relative to the node).
- The collider follows its node's world position, rotation and scale. Scripts move nodes; the engine moves colliders to match.
- No rigid-body dynamics run: no gravity, no forces, nothing moves on its own.
- Query: `world.contacts("ball", "paddle")` → `Array<{ a, b, normal, depth }>`: `a` and `b` are the `Collider` scripts (`a` from the first group), `normal` is a unit `Vector3` pointing from `b` to `a`, `depth` how far `a` must move along `normal` to separate. Touching counts as a contact. Same-group queries list each pair once. Results reflect node positions at the time of the call (so a system that moves the ball and then queries sees the new position).
- `collider.owner(Ball)` finds the `Ball` script on the collider's node or its nearest ancestor that has one.
- The editor draws every collider as a wireframe of its real shape. Hidden in play.
- Rapier is initialised once by the game shell (its WebAssembly loads asynchronously); `createWorld` in tests awaits it.

### Input

- Each player has an `Input`: `axis(name): number` (−1…1), `held(name): boolean`, `pressed(name): boolean` (went down since the previous frame).
- A controller layout declares its actions and turns its device's messages into them. Layouts today: `tilt` (axis `tilt`), `dpad` (buttons `up down left right a b`), `kart` (axis `steer`, buttons `gas brake item`). The phone protocol is unchanged; the game shell feeds `GameInstance.input(playerId, data)` through the layout.
- Each layout also declares a keyboard mapping for up to four players (revision 1's: tilt W/S and ↑/↓ with a 4/s ramp; D-pad arrows/Enter/Escape for player 1). The editor's Play mode uses it; no game code knows the difference.
- Scripts and systems read `world.input(playerId)`.

### Systems, events, frame order, game shell

Unchanged from revision 1 as built: systems run in substeps, then each script's `update` once; events from systems are visible to that frame's `update`; `defineSceneGame` owns renderer, loop, resize, input routing, teardown, with an optional render hook.

## Editor

Revision 1's shell stays: game picker, scene tree, 3D view with orbit camera and move/rotate/scale handles, inspector, undo/redo, unsaved drafts, Save through the dev-server endpoint, Play/Stop.

Changes:

- **Add menu:** Group; Mesh with any of Three.js's built-in geometries (box, sphere, cylinder, cone, capsule, torus, plane, circle, ring, …) and a standard material; Ambient, Hemisphere, Directional, Point and Spot lights; Perspective camera.
- **Inspector:** shows the selected object's own properties, grouped: Object (name, visible, transform, cast/receive shadow), Geometry (its type and its `parameters`, rebuilt on change), Material (type and its common properties: colour, emissive, emissive intensity, roughness, metalness, opacity, transparent, wireframe), Light (colour, intensity, distance, decay, angle, penumbra), Camera (fov, near, far). Driven by one descriptor list per Three.js family, not per class.
- **Scripts section:** the node's scripts in order; add (from the game's scripts plus `Collider`), remove, reorder, edit params.
- The editor's document is Three.js JSON. Undo snapshots it; drafts store it; Save writes it.

## Pong

- `scene.json` becomes Three.js JSON.
- Everything a level designer would place becomes a real scene object, editable in the editor: arena floor, walls and lines, paddles, balls, shields, power-up puck, lights.
- Effects stay script-generated runtime objects: sparks, trails, glow-light pulses, wall flashes, the HUD, the camera fit and shake, bloom.
- Hitboxes become `Collider` scripts (`cuboid` for paddles, ball and shields; `ball` for the power-up) on the paddle/ball/shield nodes. Bounce, pickup and scoring rules stay exactly as they are; only the overlap query changes to `world.contacts`.
- Input becomes `world.input(id).axis("tilt")`.
- All ported tests keep passing with the same expected values; before/after screenshots at TV and phone size still match.

## What changes in the code that exists

| Part | Fate |
|---|---|
| `packages/engine` world, frame order, events, systems, game shell, `defineSceneGame` | kept |
| `Script` | kept, plus multiple per node, `get()`, runtime marking |
| `scene.ts` (own format, `parseScene`/`formatScene`) | replaced by Three.js JSON load/save plus script validation (unknown script or param still fails loudly, naming the node) |
| `builtins.ts` Shape, Light, Camera | removed |
| `collider.ts`, `overlaps` | replaced by the Rapier `Collider` and `contacts` |
| raw `world.input` data | replaced by the `Input` system |
| `apps/editor` doc ops, history, drafts, save plugin | kept, adapted to Three.js JSON |
| `apps/editor` WIP UI (commit 5b08a38, unreviewed) | reused where it fits; inspector rebuilt to be generic |
| Pong scripts and systems | kept, adapted (colliders, input, scene objects) |

## Constraints

- Revision 1's Global Constraints still bind (CLI-only dependencies, read official docs first, dependency rule, editor never deployed, kart untouched, `npm run ready` green after each task, keep it simple).
- Rapier: use the package its official getting-started page recommends for bundlers (expected `@dimforge/rapier3d-compat`), added with the CLI to `@couch/engine`.
- Three.js stays `^0.187.0`.
- Builder and reviewer agents run on Sonnet (user request).

## Left to the builder

- The exact descriptor lists for the inspector.
- How runtime objects are marked (flag in `userData`, or a separate runtime group under each node).
- How UUID stability is kept across saves.
- Whether Rapier contact queries update incrementally or re-run detection per call, as long as results reflect current positions.

## Calls made after the builder check (mine, check these)

1. **Pong parity with Rapier.** Colliders are 3D (Pong's get a small y thickness matching their mesh). Pong's systems use `world.contacts` to find candidate pairs and keep their existing geometric checks (direction, reached/not-past, offset) to decide a bounce, so behaviour does not depend on Rapier's normal choice at box edges. Ported tests keep their expected values with today's tolerances (`toBeCloseTo` where values round-trip through world units). If an exact-boundary case (touching) differs, the rule code's own check decides, not Rapier.
2. **Collider size can change in play.** Changing a `Collider`'s params at runtime (Pong's paddle growing or shrinking) re-creates its Rapier shape; node scale is also applied. One collider per node is the norm, several are allowed. Pong's `Hitbox` child nodes go away; colliders sit on the paddle, ball and shield nodes.
3. **What Pong puts in the scene:** arena floor, walls, centre line and circle, goal lines; paddle, ball, bonus-ball, shield and power-up puck meshes; the key and ambient lights. Everything else stays script-generated (glow lights, sparks, trails, flashes, power-up symbol, HUD, camera). Three.js JSON stores colours as plain hex, so bloom "over-bright" glow multipliers are applied by scripts in `ready()`. The scene holds base colours. Player colours are applied in `ready()` and overwrite the scene's neutral colours in play, as in revision 1.
4. **Runtime objects:** everything spawned during play and everything a script adds in `build()`/`ready()` is runtime and never saved. The editor rebuilds the whole scene from its document after each committed edit (scenes are small). While dragging, it moves the object directly and commits on release.
5. **Rapier start-up:** Rapier ships only in the launcher bundle; the phone gamepad imports types only. `defineSceneGame`'s `create()` stays synchronous for the launcher: it returns at once and starts the loop when Rapier is ready, ignoring input until then. `createWorld` becomes async (tests await it). The compat package embeds its WebAssembly, so Node tests need no extra config; the first task confirms this.
6. **Input layouts live in the engine** (`tilt`, `dpad`, `kart`, matching today's `ControllerLayout`), each with its device-message adapter and keyboard mapping. Tests keep feeding raw device data with `world.setInput(id, data)`, which goes through the layout. Scripts read `world.input(id)`.
7. **Editor document = Three.js JSON:** the inspector edits specific keys and keeps everything else untouched. **Shared materials stay shared** (user's decision): editing a material shared by several objects changes all of them, and the inspector shows "shared by N objects". No make-unique button; a script can clone a material at runtime (`mesh.material = mesh.material.clone()`), which is not saved.
