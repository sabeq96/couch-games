# @couch/engine revision 3: generic input, no players, real docs

## Intent

The user asked for a **generic** engine: one that could be lifted out of this repo and used for a game that has nothing to do with couch play. Revision 2 still carries the couch launcher's format inside the engine:

- `contract.ts` holds `GameDefinition` (min/max players, controller), `Player` (palette colour), `GameContext` and `GameResult`.
- `World` knows `players` and `end(GameResult)`.
- Input is hard-wired to three phone layouts (`tilt | dpad | kart`), keyed by player id, with fixed action names and keyboard keys.

So the engine can't express: four players sharing one controller, mixed controllers in one game, a game with no players, or new actions. Revision 3 moves all couch knowledge out into a small couch layer, makes input generic, and writes real engine docs.

## Goals

- The engine has no players, no scores, no phone layouts.
- Input is inverted: **sources** (any string id) send raw messages; the game declares **actions**; **bindings** turn a source's messages into one **owner**'s actions. Scripts and systems read `world.input(owner)`.
- A plain `mount(container, options)` runs a scene and returns `{ stop, send(source, message) }`.
- The couch layer (in `packages/games`) holds the launcher format, players, palette, the phone layouts as ready-made bindings, the keyboard stand-in and score results.
- Pong plays exactly as before; the editor's Play mode keeps working.
- Generic engine docs in `packages/engine/docs/`: getting started, concepts, guides, API reference. The README keeps repo-specific content to one section.

## Non-goals

- Bindings stored in scene files / editable in the editor (approach B below).
- Gamepad API source, touch source, rebinding UI.
- Porting Kart to the engine (it stays a hand-written couch game).
- Phone protocol or launcher behaviour changes; one controller layout per couch game stays (that's the couch format, not the engine's).
- The known open items (no-camera blank screen, bundle size, `feedTilt` NaN, launcher keyboard duplication).

## Anti-goals

- Any couch word (player, score, palette, tilt/dpad/kart) left in `packages/engine/src` or its docs.
- Pong feeling different on phones or keyboard.

## Approaches considered

- **A. Bindings in code, passed to `mount` (picked).** Scene nodes only name an owner (Pong's paddle `side`). The host builds bindings when it knows its sources. Simple, no editor UI. Picked by the user ("go with your pick").
- **B. Bindings in the scene with slot placeholders.** Editor-editable, but phone ids only exist at launch, so it needs a slot→source mapping step and editor UI. Deferred.
- **C. Keep layouts in the engine, add more of them.** Doesn't fix the shape (per-player, fixed names). Rejected.

## Design

### Engine input

```ts
type ActionKind = "axis" | "button";
type Actions = Record<string, ActionKind>;            // { move: "axis", jump: "button" }

interface ActionWriter {                              // what a binding writes
  axis(name: string, value: number): void;            // clamped to −1…1; NaN ignored
  hold(name: string): void;
  release(name: string): void;
  tap(name: string): void;                            // pressed + held for this frame only
}
interface Binding {
  source: string;                                     // "keyboard", "phone:abc", "gamepad:0"
  owner: string;                                      // whose actions it writes
  read(message: unknown, input: ActionWriter): void;  // ignore messages of the wrong shape
}
interface InputOptions { actions: Actions; bindings: Array<Binding> }
```

- `world.send(source, message)` runs every binding for that source, in list order. A source with no binding is ignored.
- `world.input(owner)` → `Input` (`axis`, `held`, `pressed`, as today). An owner nothing has written reads `0`/`false`.
- Reading or writing an action that isn't declared, or of the wrong kind, throws (catches typos).
- `pressed`/tap semantics are unchanged from revision 2 (`InputState`).
- `keys(owner, map: KeyMap): Binding` — a ready-made binding for source `"keyboard"`, messages `{ key, down }`. `KeyMap` as today (`{ axis, dir } | { button }`). An axis is the sum of its held keys' directions, clamped (digital, no ramp). Keys are normalised (`normalizeKey`).
- `mount(..., { keyboard: true })` listens on `window` and sends `{ key, down }` from `"keyboard"`; it releases held keys on window blur and only `preventDefault`s keys some `keys` binding maps.

### Services

The engine has no players, but a host needs to hand game-wide things to scripts (Pong: player names, colours, "the match is over"). Generic mechanism: `mount`/`World` take `services: Array<object>`; `world.service(Cls)` returns the first instance of that class and throws if there is none. Like Godot autoloads; typed by class, no `any`.

### World

`WorldOptions`: `scene`, `scripts`, `systems`, `input?: InputOptions`, `services?: Array<object>`, `container?`, `random?`, `maxStep?`. Removed: `players`, `layout`, `end`, `setInput`, `end()`. Added: `send`, `service`. `input(owner)` replaces `input(playerId)`.

### mount

```ts
mount(container: HTMLElement, opts: MountOptions): Mounted
interface MountOptions { scene: unknown; scripts; systems; input?; services?; keyboard?: boolean;
  maxDt?: number /* default 1/30 */; maxStep?; render? }
interface Mounted { stop(): void; send(source: string, message: unknown): void }
```

Owns canvas, renderer, resize, loop, teardown, as `defineSceneGame`'s shell does now. Checks the scene (Three.js JSON, known scripts/params) synchronously and throws; starts once Rapier is up; messages sent before then are dropped; `stop()` before start means it never starts. `defineSceneGame`, `SceneGame`, `contract.ts`, `LAYOUTS`, `createKeyboard`, `Layout`, `KeyboardMessage` leave the engine.

### Couch layer (`packages/games/src/couch/`)

- `contract.ts`: today's launcher format (`GameDefinition`, `Player`, `GameContext`, `GameInstance`, `GameResult`, `ControllerLayout`, `TiltInput`, `DpadInput`, `KartInput`…), moved verbatim. `types.ts` re-exports from here.
- `layouts.ts`: per layout, its `actions` and `binding(source, owner): Binding` reading the phone messages exactly as `LAYOUTS[...].feed` did; plus the keyboard keys per player index (unchanged).
- `keyboard.ts`: `createKeyboard` moved verbatim (it sends phone-shaped messages, keeping the 4/s keyboard ramp, so editor Play feels as before).
- `Couch` service: `{ players, end(result) }`; `couch(world)` helper.
- `defineCouchGame({ id, name, minPlayers, maxPlayers, controller, owner?: (player) => string, scene, scripts, systems, maxDt, maxStep?, render? })` → `SceneGame` (`GameDefinition` + `scene`, `scripts`, `systems`, `play(ctx, scene)`). `play` mounts with bindings `phone:<player.id>` → `owner(player)` (default `player.id`) and the `Couch` service; `input(playerId, data)` → `send("phone:" + playerId, data)`.

Pong: `owner: (p) => (p.index === 0 ? "left" : "right")`; `world.input(side)`; `world.players` → `couch(world).players`; `world.end` → `couch(world).end`. Launcher and editor change imports only (the editor still calls `game.play(ctx, doc)` with keyboard players).

### Docs

`packages/engine/docs/`: `getting-started.md` (zero → a running scene with keyboard input), `concepts.md`, `guides/` (scripts & params, systems & events, input, colliders, services, rendering, scenes & editor-free authoring), `api.md` (every export). No repo names. README: short intro, link to docs, one "In this repo" section.

## Left to the builder

File splits inside the engine, test layout, exact docs wording, and whether `keys` lives in `input.ts` or `keyboard.ts`.
